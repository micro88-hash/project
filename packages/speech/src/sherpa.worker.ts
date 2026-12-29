/// <reference lib="webworker" />
/** Speech recognition (Moonshine) and synthesis (Piper) with sherpa-onnx, the engines of the Android app. */
import createModule from '../vendor/sherpa-glue.js';
import { OfflineRecognizer } from '../vendor/sherpa-asr.js';
import { createOfflineTts } from '../vendor/sherpa-tts.js';
import wasmUrl from '../vendor/sherpa.wasm?url';
import { contentFile, serve } from './rpc.ts';

const ASR = 'sherpa/asr/moonshine-tiny-en/', TTS = 'sherpa/tts/arctic/';
let query = '', base = '';
let module: ReturnType<typeof createModule> | undefined;
let recognizer: Promise<OfflineRecognizer> | undefined;
let voice: Promise<ReturnType<typeof createOfflineTts>> | undefined;

const mod = () => (module ??= createModule({ locateFile: () => new URL(wasmUrl, self.location.href).href }));
async function put(path: string): Promise<string> {
  const bytes = await contentFile(`${base}${path}${query}`);
  const name = '/' + path.replaceAll('/', '_');
  (await mod()).FS.writeFile(name, bytes);
  return name;
}
const common = { numThreads: 1, debug: 0, provider: 'cpu' };

const loadAsr = () => (recognizer ??= (async () => {
  const [encoder, mergedDecoder, tokens] = await Promise.all(['encoder_model.ort', 'decoder_model_merged.ort', 'tokens.txt'].map((f) => put(ASR + f)));
  return new OfflineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: { moonshine: { encoder, mergedDecoder }, tokens, ...common }, decodingMethod: 'greedy_search',
  }, await mod());
})().catch((e) => { recognizer = undefined; throw e; }));

const loadTts = () => (voice ??= (async () => {
  const [model, lexicon, tokens] = await Promise.all(['en_US-arctic-medium.onnx', 'lexicon-en-us.txt', 'tokens.txt'].map((f) => put(TTS + f)));
  return createOfflineTts(await mod(), {
    offlineTtsModelConfig: { offlineTtsVitsModelConfig: { model, lexicon, tokens }, ...common }, maxNumSentences: 1,
  });
})().catch((e) => { voice = undefined; throw e; }));

const handlers = {
  configure(contentBase: string, contentQuery: string) { base = contentBase; query = contentQuery; },
  async warmUp() { await loadTts(); await loadAsr(); },
  async warmUpVoice() { await loadTts(); },
  /** `pcm`: 16 kHz mono with the silence of SpeechText.prepareForAsr around it. */
  async transcribe(pcm: Float32Array): Promise<string> {
    const asr = await loadAsr();
    const stream = asr.createStream();
    try {
      stream.acceptWaveform(16000, pcm);
      asr.decode(stream);
      return asr.getResult(stream).text.trim();
    } finally { stream.free(); }
  },
  /** 22,050 Hz mono samples. */
  async synthesize(text: string, sid: number, speed: number): Promise<Float32Array> {
    return (await loadTts()).generate({ text, sid, speed }).samples;
  },
};
export type SherpaHandlers = typeof handlers;
serve(handlers);
