import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCopy } from './nodeDb.mjs';
import * as daos from '../packages/data/src/generated/daos.ts';
import { shapes } from '../packages/data/src/generated/entities.ts';

const db = openCopy();

test('every generated column exists in the shipped database', () => {
  const bad = [];
  for (const [name, s] of Object.entries(shapes)) {
    if (!s.table) continue;
    const real = new Set(db.all(`PRAGMA table_info(\`${s.table}\`)`).map((c) => c.name));
    if (!real.size) { bad.push(`${name}: no table ${s.table}`); continue; }
    const embedded = (s.embedded ?? []).flatMap((e) => shapes[e.shape].cols.map((c) => e.prefix + c[1]));
    for (const c of [...s.cols.map((x) => x[1]), ...embedded]) if (!real.has(c)) bad.push(`${name}.${c}`);
    for (const c of s.pk) if (!real.has(c)) bad.push(`${name} pk ${c}`);
    if (!s.pk.length) bad.push(`${name}: no primary key`);
  }
  assert.deepEqual(bad, []);
});

test('every read query runs and maps', () => {
  let n = 0;
  for (const Dao of Object.values(daos)) {
    const dao = new Dao(db);
    for (const fn of Object.getOwnPropertyNames(Dao.prototype)) {
      if (fn === 'constructor') continue;
      const src = Dao.prototype[fn].toString();
      if (!/return (list|one|need)\s*\(/.test(src)) continue;
      const params = /^\w+\(([^)]*)\)/.exec(src)[1].split(',').map((s) => s.trim()).filter(Boolean);
      const args = params.map((p) => (new RegExp(`IN \\(\\s*:${p}\\s*\\)`, 'i').test(src) ? [1, 2] : 1));
      try { dao[fn](...args); } catch (e) {
        if (!String(e.message).startsWith('The query returned no row')) throw new Error(`${Dao.name}.${fn}: ${e.message}`);
      }
      n++;
    }
  }
  assert.ok(n > 100, `only ${n} queries ran`);
});
