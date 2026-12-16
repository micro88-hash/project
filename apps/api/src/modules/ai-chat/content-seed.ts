import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { mongo } from "mongoose";

type Db = mongo.Db;
type Document = mongo.Document;

/**
 * The conversation content (templates, scenarios, questions) lives in MongoDB. It is seeded once,
 * on the first start, from packages/lola-engine: content/ (the Android app's bank) plus
 * seed/*.json.gz (the generated extra bank, tools/extra_content.py). After that the database is the
 * source: the engine's content folder is rebuilt from it on every start, so the seed runs again
 * only when an admin empties the collections (or runs `pnpm seed:chat-content -- --reset`).
 */
export const CONTENT_COLLECTIONS = {
  templates: "ai_content_templates",
  scenarios: "ai_content_scenarios",
  questions: "ai_content_questions",
  meta: "ai_content_meta",
} as const;

const SEED_VERSION = 1;
const BATCH = 5000;
/** Fields the seed adds to each item; they are removed again when the engine files are written. */
const STORE_FIELDS = { _id: 0, topic: 0, source: 0, order: 0 } as const;

type Manifest = { topics: string; questions: string[]; templates: string[]; intents: string[]; entities: string[];
  vocabulary: string[]; grammar: string; lexicon: string; version: number };
type QuestionFile = { topic: string; scenarios: Document[]; questions: Document[] };
type ExtraQuestions = { version: number; topics: Record<string, { scenarios: Document[]; questions: Document[] }> };
type SeedMeta = { _id: string; version: number; seededAt: Date; counts: Record<string, number> };

export type SeedResult = { seeded: boolean; counts: Record<string, number> };
export type ExportResult = { contentDir: string; templates: number; scenarios: number; questions: number; topics: number };

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const readGzJson = <T>(path: string): T => JSON.parse(gunzipSync(readFileSync(path)).toString("utf8")) as T;

/** Seeds the content collections unless a previous seed finished (or `reset` is set). */
export async function seedChatContent(db: Db, packageDir: string, options: { reset?: boolean; log?: (line: string) => void } = {}): Promise<SeedResult> {
  const log = options.log ?? (() => undefined);
  const meta = db.collection<SeedMeta>(CONTENT_COLLECTIONS.meta);
  const done = await meta.findOne({ _id: "seed" });
  if (done && !options.reset) return { seeded: false, counts: done.counts };

  const contentDir = join(packageDir, "content");
  const seedDir = join(packageDir, "seed");
  const manifest = readJson<Manifest>(join(contentDir, "manifest.json"));
  const extraQuestionsFile = join(seedDir, "extra-questions.json.gz");
  const extraTemplatesFile = join(seedDir, "extra-templates.json.gz");
  for (const file of [extraQuestionsFile, extraTemplatesFile]) {
    if (!existsSync(file)) throw new Error(`Seed file missing: ${file}`);
  }

  // A seed that stopped halfway left no meta document: start again from empty collections.
  await meta.deleteMany({});
  const templates = db.collection(CONTENT_COLLECTIONS.templates);
  const scenarios = db.collection(CONTENT_COLLECTIONS.scenarios);
  const questions = db.collection(CONTENT_COLLECTIONS.questions);
  for (const collection of [templates, scenarios, questions]) await collection.deleteMany({});
  await templates.createIndexes([{ key: { id: 1 }, unique: true }, { key: { order: 1 } }]);
  for (const collection of [scenarios, questions]) {
    await collection.createIndexes([{ key: { id: 1 }, unique: true }, { key: { topic: 1, order: 1 } }]);
  }

  const counts: Record<string, number> = { templates: 0, scenarios: 0, questions: 0, extraTemplates: 0, extraScenarios: 0, extraQuestions: 0 };
  const insert = async (name: "templates" | "scenarios" | "questions", items: Document[], source: "base" | "extra", fields: Document, start: number) => {
    const collection = { templates, scenarios, questions }[name];
    for (let i = 0; i < items.length; i += BATCH) {
      const docs = items.slice(i, i + BATCH).map((item, j) => ({ ...item, ...fields, source, order: start + i + j }));
      await collection.insertMany(docs, { ordered: false });
    }
    counts[name] += items.length;
    if (source === "extra") counts[`extra${name[0].toUpperCase()}${name.slice(1)}`] += items.length;
  };

  const baseTemplates = manifest.templates.flatMap((file) => readJson<{ templates: Document[] }>(join(contentDir, file)).templates);
  const extraTemplates = readGzJson<{ templates: Document[] }>(extraTemplatesFile).templates;
  await insert("templates", baseTemplates, "base", {}, 0);
  await insert("templates", extraTemplates, "extra", {}, baseTemplates.length);
  log(`seeded ${counts.templates} templates`);

  const extra = readGzJson<ExtraQuestions>(extraQuestionsFile).topics;
  const seen = new Set<string>();
  for (const file of manifest.questions) {
    const bank = readJson<QuestionFile>(join(contentDir, file));
    const more = extra[bank.topic] ?? { scenarios: [], questions: [] };
    const topic = { topic: bank.topic };
    await insert("scenarios", bank.scenarios, "base", topic, 0);
    await insert("scenarios", more.scenarios, "extra", topic, bank.scenarios.length);
    await insert("questions", bank.questions, "base", topic, 0);
    await insert("questions", more.questions, "extra", topic, bank.questions.length);
    seen.add(bank.topic);
  }
  const unknown = Object.keys(extra).filter((topic) => !seen.has(topic));
  if (unknown.length) throw new Error(`Extra questions for topics without a question file: ${unknown.join(", ")}`);
  log(`seeded ${counts.scenarios} scenarios and ${counts.questions} questions`);

  await meta.insertOne({ _id: "seed", version: SEED_VERSION, seededAt: new Date(), counts });
  return { seeded: true, counts };
}

/**
 * Writes the engine's content folder: the package's other content files (topics, intents, entities,
 * vocabulary, grammar, lexicon) and templates.json + questions/<topic>.json from the database.
 * The folder is built next to the target and swapped in, so a failed export keeps the last one.
 */
export async function exportChatContent(db: Db, packageDir: string, outDir: string): Promise<ExportResult> {
  const contentDir = join(packageDir, "content");
  const manifest = readJson<Manifest>(join(contentDir, "manifest.json"));
  const work = `${outDir}.tmp-${process.pid}`;
  // Folders left by an export that was stopped halfway (for example by a dev-server restart).
  mkdirSync(dirname(outDir), { recursive: true });
  for (const name of readdirSync(dirname(outDir))) {
    if (name.startsWith(`${basename(outDir)}.tmp-`)) rmSync(join(dirname(outDir), name), { recursive: true, force: true });
  }
  mkdirSync(join(work, "questions"), { recursive: true });

  for (const file of [manifest.topics, manifest.grammar, manifest.lexicon, ...manifest.intents, ...manifest.entities, ...manifest.vocabulary]) {
    mkdirSync(join(work, file, ".."), { recursive: true });
    cpSync(join(contentDir, file), join(work, file));
  }

  const templates = await db.collection(CONTENT_COLLECTIONS.templates)
    .find({}, { projection: STORE_FIELDS }).sort({ order: 1, id: 1 }).toArray();
  writeFileSync(join(work, "templates.json"), JSON.stringify({ templates }));

  const scenarios = db.collection(CONTENT_COLLECTIONS.scenarios);
  const questions = db.collection(CONTENT_COLLECTIONS.questions);
  const topics = (await questions.distinct("topic")).filter((topic): topic is string => typeof topic === "string").sort();
  const files: string[] = [];
  let scenarioCount = 0;
  let questionCount = 0;
  for (const topic of topics) {
    if (!/^[a-z0-9_]+$/.test(topic)) throw new Error(`Invalid topic id in ${CONTENT_COLLECTIONS.questions}: ${topic}`);
    const topicScenarios = await scenarios.find({ topic }, { projection: STORE_FIELDS }).sort({ order: 1, id: 1 }).toArray();
    const topicQuestions = await questions.find({ topic }, { projection: STORE_FIELDS }).sort({ order: 1, id: 1 }).toArray();
    const file = `questions/${topic}.json`;
    writeFileSync(join(work, file), JSON.stringify({ topic, scenarios: topicScenarios, questions: topicQuestions }));
    files.push(file);
    scenarioCount += topicScenarios.length;
    questionCount += topicQuestions.length;
  }

  writeFileSync(join(work, "manifest.json"), JSON.stringify({ ...manifest, questions: files, templates: ["templates.json"] }, null, 2));
  rmSync(outDir, { recursive: true, force: true });
  renameSync(work, outDir);
  return { contentDir: outDir, templates: templates.length, scenarios: scenarioCount, questions: questionCount, topics: files.length };
}
