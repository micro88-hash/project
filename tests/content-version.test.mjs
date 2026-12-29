import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentUrl, loadContentVersion } from '../packages/platform/src/content.ts';

const pack = { version: '21-test', dbVersion: 21, totalSize: 1, count: 1 };
const kept = new Map();
globalThis.fetch = async () => Response.json(pack);
globalThis.caches = { open: async (name) => ({ put: async (url, r) => { kept.set(`${name} ${url}`, await r.json()); } }) };
const wait = () => new Promise((r) => setTimeout(r, 20));

test('the first start keeps the content version for starts without a network', async () => {
  globalThis.location = { protocol: 'https:' };
  assert.deepEqual(await loadContentVersion(), pack);
  await wait();
  assert.deepEqual(kept.get('lola-version /content/version.json'), pack); // the names sw.js reads
  assert.equal(contentUrl('a b/c.webp'), '/content/a%20b/c.webp?v=21-test');
});

test('the PC version keeps nothing', async () => {
  kept.clear();
  globalThis.location = { protocol: 'lola:' };
  await loadContentVersion();
  await wait();
  assert.equal(kept.size, 0);
});
