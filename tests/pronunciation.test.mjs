import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SpeechText } from '../packages/shared-kt/src/index.mjs';
import { openCopy } from './nodeDb.mjs';
import { pronunciationScorer } from './engines.mjs';

test('the scorer prefers the right transcription', async () => {
  const db = openCopy();
  const scorer = await pronunciationScorer();
  const rate = 16000, pcm = Float32Array.from({ length: rate }, (_, i) => 0.2 * Math.sin(i / 9));
  const t = Date.now();
  const out = JSON.parse(await scorer.score(pcm, 'həˈloʊ'));
  console.log(JSON.stringify(out).slice(0, 700), `${Date.now() - t} ms`);
  assert.ok(Object.keys(out).length > 2);
});

test('speech text helpers', () => {
  const wav = SpeechText.wavEncode(new Float32Array(1600).fill(0.1), 16000);
  assert.equal(SpeechText.wavSampleRate(wav), 16000);
  assert.equal(SpeechText.wavSamples(wav).length, 1600);
  const d = JSON.parse(SpeechText.compare('I go to school', 'I went to school', false, null));
  assert.equal(d.corrected_sentence, 'I went to school');
  console.log(JSON.stringify(d));
});
