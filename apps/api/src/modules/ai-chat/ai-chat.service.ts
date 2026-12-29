import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { randomInt, randomUUID } from "node:crypto";
import { Model, Types } from "mongoose";
import type { AuthUser } from "../auth/auth.service";
import {
  AiChatMessage, AiChatMessageDocument, AiConversation, AiConversationDocument, AiGrammarMistake, AiLearnerProfile, AiLearningDay,
  AiMemory, AiQuestionStat, AiScenarioStat, AiWord,
} from "./ai-chat.schemas";
import { ChatContentService } from "./content.service";
import { EngineService } from "./engine.service";
import type { CefrLevel, LearnerContext, MemoryType, SessionState, TurnResult, VocabStatus } from "./engine.types";

/** Onboarding answers -> CEFR level the engine talks at. */
const LEVEL_BY_ONBOARDING: Record<string, CefrLevel> = {
  beginner: "A1",
  elementary: "A2",
  intermediate: "B1",
  advanced: "C1",
  "not-sure": "A2",
};

export type ChatMessageView = {
  id: string;
  fromUser: boolean;
  text: string;
  correction: AiChatMessage["correction"];
  highlights: AiChatMessage["highlights"];
  suggestions: string[];
  createdAt: Date;
};

export type ConversationView = {
  id: string;
  title: string;
  topics: string[];
  currentTopic: string;
  level: string;
  ended: boolean;
  learnerTurns: number;
  corrections: number;
  newWords: number;
  createdAt: Date;
  updatedAt: Date;
};

/** Local calendar day number, the unit the engine uses for daily variation and history. */
function epochDay(date = new Date()): number {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);
}

/**
 * The AI chat's data layer: the Android ConversationRepository on MongoDB. Every turn builds a
 * fresh LearnerContext, runs the engine and stores everything the turn produced.
 */
@Injectable()
export class AiChatService {
  /** One turn at a time per conversation: the engine state of turn n is the input of turn n+1. */
  private readonly turnLocks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly engine: EngineService,
    private readonly content: ChatContentService,
    @InjectModel(AiConversation.name) private readonly conversations: Model<AiConversation>,
    @InjectModel(AiChatMessage.name) private readonly messages: Model<AiChatMessage>,
    @InjectModel(AiLearnerProfile.name) private readonly profiles: Model<AiLearnerProfile>,
    @InjectModel(AiMemory.name) private readonly memories: Model<AiMemory>,
    @InjectModel(AiWord.name) private readonly words: Model<AiWord>,
    @InjectModel(AiGrammarMistake.name) private readonly mistakes: Model<AiGrammarMistake>,
    @InjectModel(AiQuestionStat.name) private readonly questionStats: Model<AiQuestionStat>,
    @InjectModel(AiScenarioStat.name) private readonly scenarioStats: Model<AiScenarioStat>,
    @InjectModel(AiLearningDay.name) private readonly days: Model<AiLearningDay>,
  ) {}

  async status() {
    try {
      const info = await this.engine.info();
      return { ready: true, semanticModel: info.semantic, grammarModel: info.grammarModel, error: null };
    } catch (error) {
      return { ready: false, semanticModel: false, grammarModel: null, error: (error as Error).message };
    }
  }

  /** The engine's topics, with how many of each topic's scenarios this learner has completed. */
  async topics(user: AuthUser) {
    await this.content.ready();
    const completed = await this.scenarioStats.aggregate<{ _id: string; count: number }>([
      { $match: { userId: this.userId(user) } },
      { $group: { _id: "$topic", count: { $sum: 1 } } },
    ]);
    const byTopic = new Map(completed.map((row) => [row._id, row.count]));
    return this.content.topics.map((topic) => ({ ...topic, completedScenarios: byTopic.get(topic.id) ?? 0 }));
  }

  async recent(user: AuthUser, limit = 10): Promise<ConversationView[]> {
    const list = await this.conversations.find({ userId: this.userId(user) }).sort({ updatedAt: -1 }).limit(limit).exec();
    return list.map((conversation) => this.toConversationView(conversation));
  }

  async get(user: AuthUser, id: string) {
    const conversation = await this.findOwned(user, id);
    const messages = await this.messages.find({ conversationId: conversation._id }).sort({ createdAt: 1, _id: 1 }).exec();
    return { conversation: this.toConversationView(conversation), messages: messages.map((m) => this.toMessageView(m)) };
  }

  /** Starts a conversation on [topicId] (Android: ConversationRepository.start). */
  async start(user: AuthUser, topicId: string) {
    await this.content.ready();
    if (!this.content.topicNames.has(topicId)) throw new BadRequestException(`Unknown topic "${topicId}"`);
    const userId = this.userId(user);
    const day = epochDay();
    const ctx = await this.learnerContext(user);
    const result = await this.engine.start({
      topics: [topicId],
      epochDay: day,
      hourOfDay: new Date().getHours(),
      sessionIndexToday: await this.conversations.countDocuments({ userId, epochDay: day }),
      userSeed: await this.userSeed(userId),
      sessionId: randomUUID(),
    }, ctx);

    // Only one open conversation at a time, as on Android.
    await this.conversations.updateMany({ userId, ended: false }, { $set: { ended: true } });
    const conversation = await this.conversations.create({
      userId,
      sessionId: result.state.sessionId,
      title: this.content.topicNames.get(topicId) ?? topicId,
      topics: [topicId],
      level: ctx.settings.level,
      epochDay: day,
      stateJson: JSON.stringify(result.state),
    });
    await this.insertBotMessage(conversation, userId, result);
    await this.recordActivity(userId, day, { conversationStarted: true });
    return this.get(user, conversation.id);
  }

  /** Sends a learner message and stores the whole turn (Android: ConversationRepository.send). */
  async send(user: AuthUser, id: string, text: string) {
    const previous = this.turnLocks.get(id) ?? Promise.resolve();
    const turn = previous.catch(() => undefined).then(() => this.runTurn(user, id, text));
    this.turnLocks.set(id, turn);
    try {
      return await turn;
    } finally {
      if (this.turnLocks.get(id) === turn) this.turnLocks.delete(id);
    }
  }

  async end(user: AuthUser, id: string) {
    const conversation = await this.findOwned(user, id);
    conversation.ended = true;
    await conversation.save();
    return { conversation: this.toConversationView(conversation) };
  }

  private async runTurn(user: AuthUser, id: string, text: string) {
    const conversation = await this.findOwned(user, id);
    if (conversation.ended) throw new BadRequestException("This conversation has ended. Start a new one to keep practising.");
    const userId = this.userId(user);
    const state = JSON.parse(conversation.stateJson) as SessionState;
    const result = await this.engine.respond(state, text, await this.learnerContext(user));
    const day = epochDay();
    const seconds = Math.min(Math.max(Date.now() - conversation.updatedAt.getTime(), 0), 120_000) / 1000;

    const userMessage = await this.messages.create({
      conversationId: conversation._id, userId, fromUser: true, text, turn: result.state.turn, correction: result.correction,
    });
    const botMessage = await this.insertBotMessage(conversation, userId, result);

    conversation.stateJson = JSON.stringify(result.state);
    conversation.learnerTurns += 1;
    conversation.corrections += result.correction ? 1 : 0;
    conversation.newWords += result.introducedWord ? 1 : 0;
    conversation.ended = result.ended;
    await conversation.save();

    await this.saveMemories(userId, result, day);
    if (result.askedQuestionId) {
      await this.questionStats.updateOne(
        { userId, questionId: result.askedQuestionId },
        { $set: { lastEpochDay: day }, $inc: { count: 1 } },
        { upsert: true },
      );
    }
    if (result.completedScenario) {
      await this.scenarioStats.updateOne(
        { userId, scenarioId: result.completedScenario },
        { $set: { lastCompletedDay: day, topic: this.content.scenarioTopic.get(result.completedScenario) ?? "" }, $inc: { timesCompleted: 1 } },
        { upsert: true },
      );
    }
    const added = await this.markWordsSeen(userId, [...result.vocabulary, ...(result.introducedWord ? [result.introducedWord] : [])], day);
    for (const issue of result.correction?.issues ?? []) {
      await this.mistakes.updateOne(
        { userId, ruleId: issue.ruleId },
        { $set: { lastDay: day, lastOriginal: result.correction!.original, lastCorrected: result.correction!.corrected }, $inc: { count: 1 } },
        { upsert: true },
      );
    }
    await this.recordActivity(userId, day, {
      message: true, correct: !result.correction, corrections: result.correction ? 1 : 0, words: added, seconds,
    });

    return {
      conversation: this.toConversationView(conversation),
      messages: [this.toMessageView(userMessage), this.toMessageView(botMessage)],
      summary: result.summary,
    };
  }

  /** Everything the engine needs to know about the learner, read fresh for each turn. */
  private async learnerContext(user: AuthUser): Promise<LearnerContext> {
    const userId = this.userId(user);
    const [memories, questions, scenarios, words, mistakes, conversationCount] = await Promise.all([
      this.memories.find({ userId }).lean().exec(),
      this.questionStats.find({ userId }).lean().exec(),
      this.scenarioStats.find({ userId }).lean().exec(),
      this.words.find({ userId }, { word: 1, status: 1 }).lean().exec(),
      this.mistakes.find({ userId }).sort({ count: -1 }).limit(10).lean().exec(),
      this.conversations.countDocuments({ userId }),
    ]);
    return {
      settings: { level: LEVEL_BY_ONBOARDING[user.onboarding.englishLevel ?? ""] ?? "A2" },
      userName: user.onboarding.preferredName || null,
      memories: memories.map((m) => ({
        key: m.key, type: m.type as MemoryType, value: m.value, entityId: m.entityId, category: m.category, topic: m.topic,
        sessionId: m.sessionId, createdDay: m.createdDay, lastUsedDay: m.lastUsedDay, mentions: m.mentions, confidence: m.confidence,
      })),
      questionHistory: Object.fromEntries(questions.map((q) => [q.questionId, { lastEpochDay: q.lastEpochDay, count: q.count }])),
      scenarioHistory: Object.fromEntries(scenarios.map((s) => [s.scenarioId, s.lastCompletedDay])),
      vocabulary: Object.fromEntries(words.map((w) => [w.word, w.status as VocabStatus])),
      frequentErrors: mistakes.map((m) => m.ruleId),
      conversationCount,
    };
  }

  private async insertBotMessage(conversation: AiConversationDocument, userId: Types.ObjectId, result: TurnResult) {
    return this.messages.create({
      conversationId: conversation._id,
      userId,
      fromUser: false,
      text: result.message.text,
      turn: result.state.turn,
      highlights: result.message.highlights,
      suggestions: result.suggestions,
    });
  }

  private async saveMemories(userId: Types.ObjectId, result: TurnResult, day: number) {
    for (const memory of result.newMemories) {
      const old = await this.memories.findOne({ userId, key: memory.key }).lean().exec();
      await this.memories.updateOne(
        { userId, key: memory.key },
        {
          $set: {
            type: memory.type, value: memory.value, entityId: memory.entityId ?? null, category: memory.category ?? null,
            topic: memory.topic ?? null, sessionId: old?.sessionId || result.state.sessionId, createdDay: old?.createdDay ?? day,
            lastUsedDay: old?.lastUsedDay ?? -1, mentions: (old?.mentions ?? 0) + 1,
            confidence: Math.max(old?.confidence ?? 0, memory.confidence ?? 0.7),
          },
        },
        { upsert: true },
      );
    }
    if (result.usedMemoryKeys.length) {
      await this.memories.updateMany({ userId, key: { $in: result.usedMemoryKeys } }, { $set: { lastUsedDay: day } });
    }
  }

  /** Adds catalog words the learner met to their list. Returns how many were new to the list. */
  private async markWordsSeen(userId: Types.ObjectId, words: string[], day: number): Promise<number> {
    let added = 0;
    for (const word of new Set(words)) {
      if (!this.content.vocabulary.has(word)) continue;
      const result = await this.words.updateOne(
        { userId, word },
        { $inc: { timesSeen: 1 }, $setOnInsert: { addedDay: day, dueDay: day } },
        { upsert: true },
      );
      if (result.upsertedCount) added += 1;
    }
    return added;
  }

  private async recordActivity(
    userId: Types.ObjectId,
    day: number,
    activity: { conversationStarted?: boolean; message?: boolean; correct?: boolean; corrections?: number; words?: number; seconds?: number },
  ) {
    await this.days.updateOne(
      { userId, day },
      {
        $inc: {
          conversations: activity.conversationStarted ? 1 : 0,
          messages: activity.message ? 1 : 0,
          correctMessages: activity.message && activity.correct ? 1 : 0,
          corrections: activity.corrections ?? 0,
          wordsLearned: activity.words ?? 0,
          seconds: Math.round(activity.seconds ?? 0),
        },
      },
      { upsert: true },
    );
  }

  private async userSeed(userId: Types.ObjectId): Promise<number> {
    const profile = await this.profiles.findOneAndUpdate(
      { userId },
      // A safe JavaScript integer, so the seed survives the round trip through JSON unchanged.
      { $setOnInsert: { userSeed: randomInt(0, 2 ** 47) } },
      { upsert: true, new: true },
    ).lean().exec();
    return profile!.userSeed;
  }

  private async findOwned(user: AuthUser, id: string): Promise<AiConversationDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException("Conversation not found");
    const conversation = await this.conversations.findOne({ _id: id, userId: this.userId(user) }).exec();
    if (!conversation) throw new NotFoundException("Conversation not found");
    return conversation;
  }

  private userId(user: AuthUser) {
    return new Types.ObjectId(user.id);
  }

  private toConversationView(conversation: AiConversationDocument): ConversationView {
    const state = JSON.parse(conversation.stateJson) as SessionState;
    return {
      id: conversation.id,
      title: conversation.title,
      topics: conversation.topics,
      currentTopic: state.currentTopic,
      level: conversation.level,
      ended: conversation.ended,
      learnerTurns: conversation.learnerTurns,
      corrections: conversation.corrections,
      newWords: conversation.newWords,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    };
  }

  private toMessageView(message: AiChatMessageDocument): ChatMessageView {
    return {
      id: message.id,
      fromUser: message.fromUser,
      text: message.text,
      correction: message.correction,
      highlights: message.highlights,
      suggestions: message.suggestions,
      createdAt: message.createdAt,
    };
  }
}
