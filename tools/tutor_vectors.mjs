/**
 * Calculates the tutor's sentence vectors for a content pack, so that a new device does not have to (about 30 s).
 * build_web_content.py runs this and puts the result into the pack's database.
 *
 *   LOLA_CONTENT_DIR=<content-dist> node --experimental-strip-types tools/tutor_vectors.mjs <output file>
 */
import { writeFileSync } from 'node:fs';
import { LocalBackend } from '../packages/data/src/backend/index.ts';
import { tutorEngine } from '../tests/engines.mjs';
import { openCopy } from '../tests/nodeDb.mjs';

const { engine, info } = await tutorEngine(new LocalBackend(openCopy()));
if (!info.semantic) throw new Error(`The sentence model did not load: ${info.semanticError}`);
const vectors = engine.takeNewVectors();
if (!vectors) throw new Error('No vectors were calculated');
writeFileSync(process.argv[2], new Uint8Array(vectors.buffer, vectors.byteOffset, vectors.byteLength));
console.log(`${info.computedVectors} sentence vectors, ${vectors.byteLength} bytes`);
process.exit(0); // the model's threads would keep Node running
