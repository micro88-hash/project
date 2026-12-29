// The PC version is offline: its page never asks a server, and the program passes nothing on. Only the web version has the backend.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const desktop = fileURLToPath(new URL('../apps/desktop/', import.meta.url)), pack = fileURLToPath(new URL('../content-dist/', import.meta.url));
let asked = 0;
globalThis.fetch = async () => { asked++; return Response.json({ mongodb: 'connected' }); };

test('the page of the PC version never looks for the server', async () => {
  globalThis.window = { lolaDesktop: { version: 'test' } }; // what the preload script gives the page
  const { lookForServer } = await import('../apps/web/src/server.ts');
  await lookForServer();
  assert.equal(asked, 0);
});

test('the program itself opens no connection', () => {
  for (const f of readdirSync(`${desktop}electron`)) assert.doesNotMatch(readFileSync(`${desktop}electron/${f}`, 'utf8'), /\bfetch\(|\bnet\b.*from 'electron'|from 'node:(https?|net|tls)'|\/api\//, f);
});

test('the content pack brings the models of every engine', { skip: !existsSync(pack) && 'no content-dist' }, () => {
  for (const f of ['sherpa/asr/moonshine-tiny-en/encoder_model.ort', 'sherpa/asr/moonshine-tiny-en/decoder_model_merged.ort', 'sherpa/asr/moonshine-tiny-en/tokens.txt', // recognition
    'sherpa/tts/arctic/en_US-arctic-medium.onnx', 'sherpa/tts/arctic/lexicon-en-us.txt', 'sherpa/tts/arctic/tokens.txt', // voices
    'pronunciada/model.q4.onnx', 'pronunciada/zipa_tokens.txt', // pronunciation
    'tutor/models/gec_t5_small_encoder_int8.onnx', 'tutor/models/gec_t5_small_decoder_int8.onnx', 'tutor/models/minilm_l6_v2_qint8.onnx', 'tutor/models/vocab.txt', 'tutor/models/gec_spiece.tsv']) assert.ok(existsSync(pack + f), f); // tutor
});
