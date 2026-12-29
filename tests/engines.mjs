/** The Kotlin engines in Node, on onnxruntime-web and the content pack: the same code the web workers run. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { PronunciationScorerJs, TutorEngineJs } from '../packages/shared-kt/src/index.mjs';
import { onnxFactory } from '../packages/speech/src/ort.ts';

/** The content pack: content-dist/, or the folder in LOLA_CONTENT_DIR. */
export const content = process.env.LOLA_CONTENT_DIR ? pathToFileURL(`${process.env.LOLA_CONTENT_DIR}/`) : new URL('../content-dist/', import.meta.url);
export const readContent = (path) => { const b = readFileSync(new URL(path, content)); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };

const require = createRequire(new URL('../packages/speech/package.json', import.meta.url));
const module = await import(pathToFileURL(require.resolve('onnxruntime-web/wasm')).href);
const ort = module.env ? module : module.default;
ort.env.wasm.numThreads = 4;
export const factory = onnxFactory(ort, async (path) => readContent(path));

const i8 = (b) => new Int8Array(b.buffer, b.byteOffset, b.byteLength);
export async function tutorEngine(backend) {
  const engine = new TutorEngineJs(factory);
  for (const f of ['vocab.txt', 'gec_spiece.tsv']) engine.putFile(`tutor/models/${f}`, i8(readContent(`tutor/models/${f}`)));
  const custom = new TextDecoder().decode(readContent('tutor/custom/my_content.json'));
  const vectors = backend.misc.getTutorVectors();
  const info = JSON.parse(await engine.init(JSON.stringify(backend.misc.getTutorTables()), JSON.stringify([custom]), 'tutor/models', 4, vectors && i8(vectors)));
  return { engine, info };
}
export async function pronunciationScorer() {
  const scorer = new PronunciationScorerJs(factory);
  await scorer.init('pronunciada/model.q4.onnx', new TextDecoder().decode(readContent('pronunciada/zipa_tokens.txt')), 4);
  return scorer;
}
