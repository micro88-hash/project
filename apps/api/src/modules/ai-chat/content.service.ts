import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectConnection } from "@nestjs/mongoose";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Connection } from "mongoose";
import { exportChatContent, seedChatContent } from "./content-seed";

export type ChatTopic = { id: string; name: string; description: string; scenarioCount: number };

type Manifest = { topics: string; questions: string[]; vocabulary: string[] };
type TopicFile = { topics: Array<{ id: string; name: string; description: string }> };
type QuestionFile = { topic: string; scenarios: Array<{ id: string }> };
type VocabularyFile = { words: Array<{ w: string }> };

/**
 * Owns the conversation content. On start it seeds MongoDB once (see content-seed.ts), writes the
 * engine's content folder from the database and reads the facts the API needs besides the engine.
 * If the database step fails, the engine runs on the package's own content instead.
 */
@Injectable()
export class ChatContentService implements OnModuleInit {
  private readonly logger = new Logger(ChatContentService.name);
  readonly packageDir: string;
  /** The folder the engine loads; valid once ready() resolves. */
  contentDir: string;
  topics: ChatTopic[] = [];
  topicNames = new Map<string, string>();
  /** Words in the vocabulary catalog: only these are tracked as the learner's words. */
  vocabulary = new Set<string>();
  scenarioTopic = new Map<string, string>();
  private readonly exportDir: string;
  private preparing?: Promise<void>;

  constructor(config: ConfigService, @InjectConnection() private readonly connection: Connection) {
    this.packageDir = resolve(config.get<string>("engine.dir") ?? "../../packages/lola-engine");
    this.exportDir = resolve(config.get<string>("storageRoot") ?? "../../storage", "engine-content");
    this.contentDir = join(this.packageDir, "content");
  }

  onModuleInit(): Promise<void> {
    return this.ready();
  }

  ready(): Promise<void> {
    this.preparing ??= this.prepare();
    return this.preparing;
  }

  private async prepare() {
    try {
      const db = this.connection.db;
      if (!db) throw new Error("MongoDB is not connected");
      const seed = await seedChatContent(db, this.packageDir, { log: (line) => this.logger.log(`Chat content: ${line}`) });
      if (seed.seeded) this.logger.log(`Chat content seeded into MongoDB (${JSON.stringify(seed.counts)})`);
      const exported = await exportChatContent(db, this.packageDir, this.exportDir);
      this.contentDir = exported.contentDir;
      this.logger.log(
        `Chat content from MongoDB: ${exported.templates} templates, ${exported.scenarios} scenarios, `
        + `${exported.questions} questions in ${exported.topics} topics`,
      );
    } catch (error) {
      this.logger.error(`Chat content could not be loaded from MongoDB, using the package content: ${(error as Error).message}`);
      this.contentDir = join(this.packageDir, "content");
    }
    this.readFacts();
  }

  private readFacts() {
    const read = <T>(file: string): T => JSON.parse(readFileSync(join(this.contentDir, file), "utf8")) as T;
    const manifest = read<Manifest>("manifest.json");

    const scenarioTopic = new Map<string, string>();
    const scenarioCount = new Map<string, number>();
    for (const file of manifest.questions) {
      const questions = read<QuestionFile>(file);
      for (const scenario of questions.scenarios ?? []) {
        scenarioTopic.set(scenario.id, questions.topic);
        scenarioCount.set(questions.topic, (scenarioCount.get(questions.topic) ?? 0) + 1);
      }
    }

    this.scenarioTopic = scenarioTopic;
    this.topics = read<TopicFile>(manifest.topics).topics.map((topic) => ({
      id: topic.id,
      name: topic.name,
      description: topic.description,
      scenarioCount: scenarioCount.get(topic.id) ?? 0,
    }));
    this.topicNames = new Map(this.topics.map((topic) => [topic.id, topic.name]));
    this.vocabulary = new Set(manifest.vocabulary.flatMap((file) => read<VocabularyFile>(file).words.map((word) => word.w)));
  }
}
