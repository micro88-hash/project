// The server that keeps accounts and progress in MongoDB (apps/api), asked over HTTP. It gets a database of its own, which is deleted afterwards.
// Needs a running MongoDB (scripts/start-mongodb.ps1) and `pnpm build:api`; without them these tests are skipped.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect, createServer } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const API = fileURLToPath(new URL('../apps/api/', import.meta.url)), NAME = `lolaDB_test_${process.pid}`;
const MONGO = `mongodb://127.0.0.1:3000/${NAME}`;
/** A free port: never another server that runs already. */
const PORT = await new Promise((resolve) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const reachable = await new Promise((resolve) => { const s = connect(3000, '127.0.0.1', () => { s.destroy(); resolve(true); }); s.on('error', () => resolve(false)); s.setTimeout(2000, () => { s.destroy(); resolve(false); }); });
const skip = !reachable ? 'MongoDB is not running on port 3000' : !existsSync(`${API}dist/main.js`) ? 'the server is not built' : false;

describe('server', { skip }, () => {
  let server, db;
  before(async () => {
    db = await createRequire(`${API}package.json`)('mongoose').createConnection(MONGO).asPromise();
    server = spawn(process.execPath, ['dist/main.js'], { cwd: API, stdio: 'ignore', env: { ...process.env, MONGODB_URI: MONGO, API_PORT: String(PORT), ENGINE_DIR: 'none' } });
    for (let i = 0; ; i++) {
      try { if ((await fetch(`http://127.0.0.1:${PORT}/api/v1/health`)).ok) break; } catch (e) { if (i > 200 || server.exitCode !== null) throw e; }
      await new Promise((r) => setTimeout(r, 200));
    }
  });
  after(async () => { server?.kill(); if (db) { assert.match(db.name, /^lolaDB_test_\d+$/); await db.dropDatabase(); await db.close(); } });

  /** A browser: keeps the cookie. */
  const learner = () => {
    let cookie = '';
    return async (path, body, raw) => {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/v1/${path}`, { method: body || raw ? 'POST' : 'GET', headers: { ...(cookie && { Cookie: cookie }), 'Content-Type': 'application/json' }, body: raw ?? (body && JSON.stringify(body)) });
      const own = r.headers.getSetCookie().find((c) => c.includes('Path=/api/v1;'));
      if (own) cookie = own.split(';')[0];
      return { status: r.status, body: await r.json() };
    };
  };
  const person = (n) => ({ name: `Learner ${n}`, username: `learner${n}`, email: `learner${n}@example.com`, phoneNumber: '+1 555 0100', password: 'a good password' });
  const word = (key, right) => ({ kind: 'word_progress_info', key: String(key), data: { wordId: key, right, note: null } });

  test('the database of this test is a new one', () => assert.notEqual(db.name, 'lolaDB'));

  test('nobody loads or saves without signing in', async () => {
    const ask = learner();
    assert.equal((await ask('progress')).status, 401);
    assert.equal((await ask('progress', { base: 0, changes: [word(1, 1)] })).status, 401);
    assert.equal((await ask('auth/me')).status, 401);
  });

  test('two devices of one learner, and nothing for another learner', async () => {
    const pc = learner(), phone = learner(), other = learner();
    assert.equal((await pc('auth/register', person(1))).status, 201);
    assert.equal((await phone('auth/login', { usernameOrEmail: 'LEARNER1@example.com', password: 'a good password' })).status, 201);
    assert.equal((await other('auth/register', person(2))).status, 201);
    assert.deepEqual((await pc('progress')).body, { changes: [], revision: 0, more: false });
    assert.deepEqual(await pc('progress', { base: 0, changes: [word(1, 3), word(2, 0)] }), { status: 200, body: { revision: 1 } });
    assert.equal((await phone('progress', { base: 0, changes: [word(1, 9)] })).status, 409, 'it has to load first');
    assert.deepEqual((await phone('progress?after=0')).body, { changes: [word(1, 3), word(2, 0)], revision: 1, more: false });
    assert.equal((await phone('progress', { base: 1, changes: [{ kind: 'word_progress_info', key: '2', data: null }] })).body.revision, 2);
    assert.deepEqual((await pc('progress?after=1')).body, { changes: [{ kind: 'word_progress_info', key: '2', data: null }], revision: 2, more: false });
    assert.deepEqual((await other('progress')).body, { changes: [], revision: 0, more: false });
    const kept = await db.collection('learning_progress').find().toArray();
    assert.equal(kept.length, 2);
    assert.deepEqual(Object.keys(kept[0]).sort(), ['_id', 'data', 'key', 'kind', 'revision', 'savedAt', 'userId']);
    assert.equal((await db.collection('users').findOne({ username: 'learner1' })).progressRevision, 2);
    assert.equal((await pc('auth/logout', {})).status, 201);
    assert.equal((await pc('progress')).status, 401);
  });

  test('an account of the old web version has no counter yet', async () => {
    const ask = learner();
    await ask('auth/register', person(3));
    await db.collection('users').updateOne({ username: 'learner3' }, { $unset: { progressRevision: 1, progressSavedAt: 1 } });
    assert.deepEqual((await ask('progress')).body, { changes: [], revision: 0, more: false });
    assert.equal((await ask('progress', { base: 0, changes: [word(1, 1)] })).body.revision, 1);
  });

  test('devices that save at the same moment: one after the other', async () => {
    const ask = learner();
    await ask('auth/register', person(4));
    const answers = await Promise.all(Array.from({ length: 8 }, (_, i) => ask('progress', { base: 0, changes: [word(i, 1)] })));
    assert.deepEqual(answers.map((a) => a.status).sort(), [200, ...Array(7).fill(409)]);
    assert.equal((await ask('progress')).body.changes.length, 1);
  });

  test('a lot of progress comes in parts, and every saving in one of them', async () => {
    const ask = learner();
    await ask('auth/register', person(5));
    for (let n = 0; n < 11; n++) assert.equal((await ask('progress', { base: n, changes: Array.from({ length: 400 }, (_, i) => word(n * 400 + i, n)) })).status, 200);
    const keys = new Set();
    let after = 0, parts = 0;
    for (;;) {
      const { changes, revision, more } = (await ask(`progress?after=${after}`)).body;
      changes.forEach((c) => keys.add(c.key)); after = revision; parts++;
      assert.equal(changes.length % 400, 0);
      if (!more) break;
    }
    assert.deepEqual([keys.size, after, parts], [4400, 11, 3]);
    const long = { kind: 'free_speaking_chat_message', key: '1', data: { message: 'x'.repeat(1_600_000) } };
    assert.equal((await ask('progress', { base: 11, changes: [long] })).status, 200);
  });

  test('what is not a row of the app is refused', async () => {
    const ask = learner();
    await ask('auth/register', person(6));
    const bad = [undefined, [], 'x', [null], [{ kind: '$where', key: '1', data: {} }], [{ kind: 'a', key: '', data: {} }], [{ kind: 'a', key: { $gt: '' }, data: {} }], [{ kind: 'a', key: '1' }],
      [{ kind: 'a', key: '1', data: { x: { $gt: 1 } } }], [{ kind: 'a', key: '1', data: { $set: 1 } }], [{ kind: 'a', key: '1', data: { 'x.y': 1 } }], [{ kind: 'a', key: '1', data: [] }], Array(501).fill(word(1, 1))];
    for (const changes of bad) assert.equal((await ask('progress', { base: 0, changes })).status, 400, JSON.stringify(changes)?.slice(0, 80));
    assert.equal((await ask('progress', { base: -1, changes: [word(1, 1)] })).status, 400);
    assert.equal((await ask('progress', { base: { $gt: 0 }, changes: [word(1, 1)] })).status, 400);
    assert.equal((await ask('progress?after=x')).status, 400);
    assert.equal((await ask('progress', null, `{"base":0,"changes":[{"kind":"a","key":"1","data":{"__proto__":{"x":1}}}]}`)).status, 400);
    assert.deepEqual((await ask('progress')).body, { changes: [], revision: 0, more: false });
  });

  test('whoever learns every week stays signed in', async () => {
    const ask = learner();
    await ask('auth/register', person(7));
    const { _id } = await db.collection('users').findOne({ username: 'learner7' }), sessions = db.collection('auth_sessions');
    await sessions.updateOne({ userId: _id }, { $set: { expiresAt: new Date(Date.now() + 86_400_000) } });
    assert.equal((await ask('progress')).status, 200);
    assert.ok((await sessions.findOne({ userId: _id })).expiresAt.getTime() > Date.now() + 6 * 86_400_000);
    await sessions.updateOne({ userId: _id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    assert.equal((await ask('progress')).status, 401);
  });
});
