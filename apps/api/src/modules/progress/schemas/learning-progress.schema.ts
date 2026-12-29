import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument, Schema as MongooseSchema, Types } from "mongoose";
import { User } from "../../auth/schemas/user.schema";

export type LearningProgressDocument = HydratedDocument<LearningProgress>;
export type RowData = Record<string, string | number | null>;

/** One row of a learner: a word with its right answers, a finished lesson, a chat message ... `kind` is the table of the app's database. */
@Schema({ collection: "learning_progress", versionKey: false, minimize: false })
export class LearningProgress {
  @Prop({ required: true, type: Types.ObjectId, ref: User.name })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  kind!: string;

  @Prop({ required: true })
  key!: string;

  /** null: the learner deleted it. The document stays, so that the other devices hear of it. */
  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  data!: RowData | null;

  /** The saving that brought this version. Every saving of a learner has the next number (users.progressRevision). */
  @Prop({ required: true })
  revision!: number;

  @Prop({ required: true })
  savedAt!: Date;
}

export const LearningProgressSchema = SchemaFactory.createForClass(LearningProgress);
LearningProgressSchema.index({ userId: 1, kind: 1, key: 1 }, { unique: true });
LearningProgressSchema.index({ userId: 1, revision: 1 });
