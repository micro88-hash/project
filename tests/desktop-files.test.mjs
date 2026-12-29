/** The file server of the PC version (lola://app/…). Compile it first: pnpm --filter @lolaspeak/desktop compile */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const { serveFile } = createRequire(import.meta.url)('../apps/desktop/dist/files.js');
const base = mkdtempSync(join(tmpdir(), 'lola-files-')), root = join(base, 'root');
mkdirSync(join(root, 'a b'), { recursive: true }); mkdirSync(join(base, 'root-secret'));
writeFileSync(join(root, 'a b', 'x.mp3'), '0123456789'); writeFileSync(join(root, 'empty.txt'), ''); writeFileSync(join(base, 'secret.txt'), 'no'); writeFileSync(join(base, 'root-secret', 's.txt'), 'no');
after(() => rmSync(base, { recursive: true, force: true }));
const get = async (path, range, method) => { const r = await serveFile(root, path, method, range ?? null); return [r.status, await r.text(), r.headers]; };

test('whole files and parts of files', async () => {
  const [status, body, h] = await get('a%20b/x.mp3');
  assert.deepEqual([status, body, h.get('content-type'), h.get('content-length'), h.get('accept-ranges')], [200, '0123456789', 'audio/mpeg', '10', 'bytes']);
  assert.equal(h.get('cross-origin-embedder-policy'), 'require-corp');
  for (const [range, text, content] of [['bytes=0-', '0123456789', 'bytes 0-9/10'], ['bytes=2-4', '234', 'bytes 2-4/10'], ['bytes=-3', '789', 'bytes 7-9/10'], ['bytes=8-99', '89', 'bytes 8-9/10']]) {
    const [s, b, x] = await get('a%20b/x.mp3', range);
    assert.deepEqual([s, b, x.get('content-range'), x.get('content-length')], [206, text, content, String(text.length)], range);
  }
  assert.equal((await get('a%20b/x.mp3', 'bytes=10-'))[0], 416);
  assert.deepEqual((await get('a%20b/x.mp3', null, 'HEAD')).slice(0, 2), [200, '']);
  assert.deepEqual((await get('empty.txt')).slice(0, 2), [200, '']);
});

test('nothing outside the folder', async () => {
  for (const p of ['../secret.txt', '..%2Fsecret.txt', '..%5Csecret.txt', '%2e%2e/secret.txt', '../root-secret/s.txt', 'C:/Windows/win.ini', '/etc/passwd', 'empty.txt::$DATA', 'a%00b', '%E0%A4%A']) {
    const [status, body] = await get(p);
    assert.ok([400, 403, 404].includes(status), `${p}: ${status}`); assert.equal(body, '');
  }
  assert.equal((await get('a b'))[0], 404);
  assert.equal((await get(''))[0], 403);
});
