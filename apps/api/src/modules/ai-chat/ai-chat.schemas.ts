// Learner data for the AI chat, mirroring the Android app's Room tables (data/db/Entities.kt),
// scoped per user. Days are local epoch days, like on Android.
import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Types } from "mongoose";
import type { GrammarCorrection, VocabHighlight } from "./engine.types";

@Schema({ timestamps: true, collection: "ai_conversations" })
export class AiConversation {
  @Prop({ required: true, type: Types.ObjectId, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, unique: true })
  sessionId!: string;

  @Prop({ required: true })
  title!: string;

  @Prop({ type: [String], default: [] })
  topics!: string[];

  @Prop({ required: true })
  level!: string;

  @Prop({ required: true })
  epochDay!: number;

  /** The engine's SessionState as JSON (its keys are free-form, so it is not stored as a document). */
  @Prop({ required: true })
  stateJson!: string;

  @Prop({ default: 0 }) learnerTurns!: number;
  @Prop({ default: 0 }) corrections!: number;
  @Prop({ default: 0 }) newWords!: number;
  @Prop({ default: false }) ended!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}
export type AiConversationDocument = HydratedDocument<AiConversation>;
export const AiConversationSchema = SchemaFactory.createForClass(AiConversation);
AiConversationSchema.index({ userId: 1, updatedAt: -1 });

@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: "ai_chat_messages" })
export class AiChatMessage {
  @Prop({ required: true, type: Types.ObjectId, index: true })
  conversationId!: Types.ObjectId;

  @Prop({ required: true, type: Types.ObjectId })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  fromUser!: boolean;

  @Prop({ required: true })
  text!: string;

  @Prop({ default: 0 })
  turn!: number;

  @Prop({ type: Object, default: null })
  correction!: GrammarCorrection | null;

  @Prop({ type: [{ word: String, start: Number, end: Number, _id: false }], default: [] })
  highlights!: VocabHighlight[];

  @Prop({ type: [String], default: [] })
  suggestions!: string[];

  createdAt!: Date;
}
export type AiChatMessageDocument = HydratedDocument<AiChatMessage>;
export const AiChatMessageSchema = SchemaFactory.createForClass(AiChatMessage);

/** Per-user engine seed (deterministic daily variation, like the per-installation seed on Android). */
@Schema({ collection: "ai_learner_profiles" })
export class AiLearnerProfile {
  @Prop({ required: true, type: Types.ObjectId, unique: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  userSeed!: number;
}
export const AiLearnerProfileSchema = SchemaFactory.createForClass(AiLearnerProfile);

@Schema({ collection: "ai_memories" })
export class AiMemory {
  @Prop({ required: true, type: Types.ObjectId }) userId!: Types.ObjectId;
  @Prop({ required: true }) key!: string;
  @Prop({ required: true }) type!: string;
  @Prop({ required: true }) value!: string;
  @Prop({ type: String, default: null }) entityId!: string | null;
  @Prop({ type: String, default: null }) category!: string | null;
  @Prop({ type: String, default: null }) topic!: string | null;
  @Prop({ default: "" }) sessionId!: string;
  @Prop({ default: 0 }) createdDay!: number;
  @Prop({ default: -1 }) lastUsedDay!: number;
  @Prop({ default: 1 }) mentions!: number;
  @Prop({ default: 0.7 }) confidence!: number;
}
export const AiMemorySchema = SchemaFactory.createForClass(AiMemory);
AiMemorySchema.index({ userId: 1, key: 1 }, { unique: true });

/** A vocabulary word the learner has met, with its spaced-repetition (SM-2) state. */
@Schema({ collection: "ai_words" })
export class AiWord {
  @Prop({ required: true, type: Types.ObjectId }) userId!: Types.ObjectId;
  @Prop({ required: true }) word!: string;
  @Prop({ default: "NEW" }) status!: string;
  @Prop({ default: 2.5 }) ease!: number;
  @Prop({ default: 0 }) intervalDays!: number;
  @Prop({ default: 0 }) repetitions!: number;
  @Prop({ default: 0 }) lapses!: number;
  @Prop({ default: 0 }) dueDay!: number;
  @Prop({ default: 0 }) addedDay!: number;
  @Prop({ default: 0 }) timesSeen!: number;
}
export const AiWordSchema = SchemaFactory.createForClass(AiWord);
AiWordSchema.index({ userId: 1, word: 1 }, { unique: true });

@Schema({ collection: "ai_grammar_mistakes" })
export class AiGrammarMistake {
  @Prop({ required: true, type: Types.ObjectId }) userId!: Types.ObjectId;
  @Prop({ required: true }) ruleId!: string;
  @Prop({ default: 0 }) count!: number;
  @Prop({ default: 0 }) lastDay!: number;
  @Prop({ default: "" }) lastOriginal!: string;
  @Prop({ default: "" }) lastCorrected!: string;
}
export const AiGrammarMistakeSchema = SchemaFactory.createForClass(AiGrammarMistake);
AiGrammarMistakeSchema.index({ userId: 1, ruleId: 1 }, { unique: true });
AiGrammarMistakeSchema.index({ userId: 1, count: -1 });

@Schema({ collection: "ai_question_history" })
export class AiQuestionStat {
  @Prop({ required: true, type: Types.ObjectId }) userId!: Types.ObjectId;
  @Prop({ required: true }) questionId!: string;
  @Prop({ required: true }) lastEpochDay!: number;
  @Prop({ default: 0 }) count!: number;
}
export const AiQuestionStatSchema = SchemaFactory.createForClass(AiQuestionStat);
AiQuestionStatSchema.index({ userId: 1, questionId: 1 }, { unique: true });

@Schema({ collection: "ai_scenario_history" })
export class AiScenarioStat {
  @Prop({ required: true, type: Types.ObjectId }) userId!: Types.ObjectId;
  @Prop({ required: true }) scenarioId!: string;
  @Prop({ default: "" }) topic!: string;
  @Prop({ required: true }) lastCompletedDay!: number;
  @Prop({ default: 0 }) timesCompleted!: number;
}
export const AiScenarioStatSchema = SchemaFactory.createForClass(AiScenarioStat);
AiScenarioStatSchema.index({ userId: 1, scenarioId: 1 }, { unique: true });

/** Daily learning activity (the Android learning_progress table). */
@Schema({ collection: "ai_learning_days" })
export class AiLearningDay {
  @Prop({ required: true, type: Types.ObjectId }) userId!: Types.ObjectId;
  @Prop({ required: true }) day!: number;
  @Prop({ default: 0 }) conversations!: number;
  @Prop({ default: 0 }) messages!: number;
  @Prop({ default: 0 }) correctMessages!: number;
  @Prop({ default: 0 }) corrections!: number;
  @Prop({ default: 0 }) wordsLearned!: number;
  @Prop({ default: 0 }) seconds!: number;
}
export const AiLearningDaySchema = SchemaFactory.createForClass(AiLearningDay);
AiLearningDaySchema.index({ userId: 1, day: 1 }, { unique: true });
