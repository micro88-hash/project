import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processScore } from '../packages/speech/src/score.ts';

test('letters are colored by score, stress marks are skipped', () => {
  const r = processScore('həˈloʊ aɪ', 50, [0, 0.4, 0.9, 0.9, 0.9, 0, 1, 1]);
  assert.deepEqual(r.bad, [{ start: 0, end: 1 }]);
  assert.deepEqual(r.weak, [{ start: 1, end: 2 }]);
  assert.deepEqual(r.good, [{ start: 3, end: 6 }, { start: 7, end: 9 }]);
  assert.equal(Math.round(r.score), Math.round(5.5 / 7 * 100));
});
test('target symbols limit the score to these sounds', () => {
  const r = processScore('həˈloʊ', 50, [0, 0, 1, 1, 1], ['oʊ']);
  assert.equal(r.score, 100);
  assert.deepEqual(r.good, [{ start: 4, end: 6 }]);
});
