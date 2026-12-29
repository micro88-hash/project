/// <reference lib="webworker" />
/** The Kotlin engines (pronunciation scoring, AI Speaking tutor) on onnxruntime-web. The page starts one worker for each. */
import * as ort from 'onnxruntime-web/wasm';
import ortGlue from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { PronunciationScorerJs, TutorEngineJs } from '@lolaspeak/shared-kt';
import { onnxFactory } from './ort.ts';
import { contentFile, serve } from './rpc.ts';

const threads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
ort.env.wasm.numThreads = threads;
ort.env.wasm.wasmPaths = { mjs: new URL(ortGlue, self.location.href).href, wasm: new URL(ortWasm, self.location.href).href };

let base = '', query = '';
const load = (path: string) => contentFile(`${base}${path}${query}`);
const text = async (path: string) => new TextDecoder().decode(await load(path));
const i8 = (b: Uint8Array) => new Int8Array(b.buffer, b.byteOffset, b.byteLength);
const factory = onnxFactory(ort, load);

const MODELS = 'tutor/models';
let scorer: Promise<PronunciationScorerJs> | undefined;
let tutor: TutorEngineJs | undefined;
const engine = () => { if (!tutor) throw new Error('TUTOR_NOT_LOADED'); return tutor; };

const handlers = {
  configure(contentBase: string, contentQuery: string) { base = contentBase; query = contentQuery; },
  threads: () => threads,

  async warmUpScorer() {
    await (scorer ??= (async () => {
      const s = new PronunciationScorerJs(factory);
      await s.init('pronunciada/model.q4.onnx', await text('pronunciada/zipa_tokens.txt'), threads);
      return s;
    })().catch((e) => { scorer = undefined; throw e; }));
  },
  /** The pronunciation server's answer as JSON. */
  async score(pcm: Float32Array, transcription: string): Promise<string> {
    await handlers.warmUpScorer();
    return (await scorer!).score(pcm, transcription);
  },

  tutorLoaded: () => tutor !== undefined,
  /** Returns the engine info and, when the sentence vectors were computed now, the vectors to keep. */
  async loadTutor(tablesJson: string, vectors: Uint8Array | null): Promise<{ info: string; vectors: Uint8Array | null }> {
    const t = new TutorEngineJs(factory);
    for (const f of ['vocab.txt', 'gec_spiece.tsv']) t.putFile(`${MODELS}/${f}`, i8(await load(`${MODELS}/${f}`)));
    const custom = await text('tutor/custom/my_content.json').catch(() => null);
    const info = await t.init(tablesJson, JSON.stringify(custom ? [custom] : []), MODELS, threads, vectors && i8(vectors));
    tutor = t;
    const fresh = t.takeNewVectors();
    return { info, vectors: fresh ? new Uint8Array(fresh.buffer as ArrayBuffer, fresh.byteOffset, fresh.byteLength).slice() : null };
  },
  hasScenario: (id: string) => engine().hasScenario(id),
  startScenario(id: string, params: object, context: string): Promise<string> {
    return engine().start(JSON.stringify({ ...params, topics: [engine().scenarioTopic(id)], scenarioId: id }), context);
  },
  turn: (state: string, said: string, context: string) => engine().turn(state, said, context),
  checkGrammar: (said: string, context: string) => engine().checkGrammar(said, context),
};
export type EngineHandlers = typeof handlers;
serve(handlers);
