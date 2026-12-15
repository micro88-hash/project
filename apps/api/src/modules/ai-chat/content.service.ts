import { Injectable } from "@nestjs/common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EngineService } from "./engine.service";

export type ChatTopic = { id: string; name: string; description: string; scenarioCount: number };

type Manifest = { topics: string; questions: string[]; vocabulary: string[] };
type TopicFile = { topics: Array<{ id: string; name: string; description: string }> };
type QuestionFile = { topic: string; scenarios: Array<{ id: string }> };
type VocabularyFile = { words: Array<{ w: string }> };

/** Read-only facts from the engine's content files that the API needs besides the engine itself. */
@Injectable()
export class ChatContentService {
  readonly topics: ChatTopic[];
  readonly topicNames: Map<string, string>;
  /** Words in the vocabulary catalog: only these are tracked as the learner's words. */
  readonly vocabulary: Set<string>;
  readonly scenarioTopic: Map<string, string>;

  constructor(engine: EngineService) {
    const dir = engine.paths.contentDir;
    const read = <T>(file: string): T => JSON.parse(readFileSync(join(dir, file), "utf8")) as T;
    const manifest = read<Manifest>("manifest.json");

    this.scenarioTopic = new Map();
    const scenarioCount = new Map<string, number>();
    for (const file of manifest.questions) {
      const questions = read<QuestionFile>(file);
      for (const scenario of questions.scenarios ?? []) {
        this.scenarioTopic.set(scenario.id, questions.topic);
        scenarioCount.set(questions.topic, (scenarioCount.get(questions.topic) ?? 0) + 1);
      }
    }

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
