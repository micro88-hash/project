import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from "class-validator";

export class RegisterDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(3)
  @MaxLength(30)
  @Matches(/^[a-zA-Z0-9._-]+$/)
  username!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(7)
  @MaxLength(24)
  @Matches(/^[+()0-9.\s-]+$/)
  phoneNumber!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}

export class LoginDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(254)
  usernameOrEmail!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}

export class CompleteOnboardingDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  preferredName!: string;

  @IsIn(["travel", "career", "study", "daily-conversation"])
  learningGoal!: string;

  @IsIn(["beginner", "elementary", "intermediate", "advanced", "not-sure"])
  englishLevel!: string;

  @IsIn(["short-lessons", "conversation-practice", "structured-study", "mixed-practice"])
  practiceStyle!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @IsIn(["speaking", "listening", "vocabulary", "grammar", "pronunciation"], { each: true })
  focusAreas!: string[];

  @IsIn(["career", "travel", "study", "confidence", "personal-growth"])
  motivation!: string;

  @IsArray()
  @ArrayMinSize(5)
  @ArrayMaxSize(5)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(2, { each: true })
  englishQuizAnswers!: number[];
}

export class SaveOnboardingProgressDto {
  @IsIn(["start", "name", "personalPlan", "level", "how", "learningEfficiencyFocus", "why", "goodHands1", "test"])
  step!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(4)
  englishQuizQuestionIndex?: number;

  @IsOptional()
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  preferredName?: string;

  @IsOptional()
  @IsIn(["travel", "career", "study", "daily-conversation"])
  learningGoal?: string;

  @IsOptional()
  @IsIn(["beginner", "elementary", "intermediate", "advanced", "not-sure"])
  englishLevel?: string;

  @IsOptional()
  @IsIn(["short-lessons", "conversation-practice", "structured-study", "mixed-practice"])
  practiceStyle?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @IsIn(["speaking", "listening", "vocabulary", "grammar", "pronunciation"], { each: true })
  focusAreas?: string[];

  @IsOptional()
  @IsIn(["career", "travel", "study", "confidence", "personal-growth"])
  motivation?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(2, { each: true })
  englishQuizAnswers?: number[];
}
