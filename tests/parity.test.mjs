/**
 * The web build must score recordings like the Android app: parity/pronunciation.json holds the scores of the JVM
 * build (written by shared/src/jvmTest/…/PronunciationParityTest.kt), measured on the same recordings.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SpeechText } from '../packages/shared-kt/src/index.mjs';
import { pronunciationScorer } from './engines.mjs';

const dir = new URL('./parity/', import.meta.url);
const cases = JSON.parse(readFileSync(new URL('pronunciation.json', dir), 'utf8'));
const TOLERANCE = 0.021;   // two decimals, two builds of ONNX Runtime

test('pronunciation scores match the Android build', async () => {
  const scorer = await pronunciationScorer();
  for (const { wav, transcription, expected } of cases) {
    const b = readFileSync(new URL(wav, dir));
    const pcm = SpeechText.wavSamples(new Int8Array(b.buffer, b.byteOffset, b.byteLength));
    const got = JSON.parse(await scorer.score(pcm, transcription));
    assert.equal(got.pred, expected.pred, wav);
    assert.equal(got.char_levels_probs.length, expected.char_levels_probs.length, wav);
    expected.char_levels_probs.forEach((p, i) =>
      assert.ok(Math.abs(p - got.char_levels_probs[i]) <= TOLERANCE, `${wav} sound ${i}: ${got.char_levels_probs[i]}, Android ${p}`));
    for (const k of ['fluency', 'chars_per_second']) assert.ok(Math.abs(expected[k] - got[k]) <= 0.02 * Math.max(1, expected[k]), `${wav} ${k}`);
  }
});

test('the first sound of a native speaker is heard', () => {
  // the model writes a word boundary before the first word; it must not be taken for the first sound
  for (const { wav, expected } of cases)
    assert.ok(expected.char_levels_probs[0] > 0.5, `${wav}: ${expected.char_levels_probs[0]}`);
});
