import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true, collection: "users" })
export class User {
  @Prop({ required: true, trim: true, maxlength: 100 })
  name!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 30 })
  username!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true, maxlength: 254 })
  email!: string;

  @Prop({ required: true, trim: true, maxlength: 24 })
  phoneNumber!: string;

  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({ type: Date, default: null })
  onboardingCompletedAt!: Date | null;

  @Prop({ type: Date, default: null })
  onboardingStartedAt!: Date | null;

  @Prop({ type: String, default: null, maxlength: 32 })
  onboardingCurrentStep!: string | null;

  @Prop({ type: String, default: null, maxlength: 60 })
  preferredName!: string | null;

  @Prop({ type: String, default: null })
  learningGoal!: string | null;

  @Prop({ type: String, default: null })
  englishLevel!: string | null;

  @Prop({ type: String, default: null })
  practiceStyle!: string | null;

  @Prop({ type: [String], default: [] })
  focusAreas!: string[];

  @Prop({ type: String, default: null })
  motivation!: string | null;

  @Prop({ type: Number, default: null, min: 0, max: 5 })
  englishQuizScore!: number | null;

  @Prop({ type: [Number], default: [] })
  englishQuizAnswers!: number[];

  @Prop({ type: Number, default: 0, min: 0, max: 4 })
  englishQuizQuestionIndex!: number;

  @Prop({ type: Date, default: null })
  englishQuizCompletedAt!: Date | null;

  /** How often learning progress was saved, see modules/progress. */
  @Prop({ type: Number, default: 0 })
  progressRevision!: number;

  @Prop({ type: Date, default: null })
  progressSavedAt!: Date | null;
}

export const UserSchema = SchemaFactory.createForClass(User);
