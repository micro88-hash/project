import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { Model } from "mongoose";
import { CompleteOnboardingDto, LoginDto, RegisterDto, SaveOnboardingProgressDto } from "./dto/auth.dto";
import { AuthSession, AuthSessionDocument } from "./schemas/auth-session.schema";
import { User, UserDocument } from "./schemas/user.schema";

const PASSWORD_KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_LIFETIME_MS = 7 * DAY_MS;

export type AuthUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  phoneNumber: string;
  requiresOnboarding: boolean;
  onboarding: {
    currentStep: string | null;
    startedAt: Date | null;
    preferredName: string | null;
    learningGoal: string | null;
    englishLevel: string | null;
    practiceStyle: string | null;
    focusAreas: string[];
    motivation: string | null;
    englishQuizAnswers: number[];
    englishQuizQuestionIndex: number;
  };
};

type AuthResult = { user: AuthUser; sessionToken: string; requiresOnboarding: boolean };

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(AuthSession.name) private readonly sessions: Model<AuthSessionDocument>,
  ) {}

  async register(input: RegisterDto): Promise<AuthResult> {
    const username = input.username.trim().toLowerCase();
    const email = input.email.trim().toLowerCase();
    const passwordHash = await this.hashPassword(input.password);
    let user: UserDocument;

    try {
      user = await this.users.create({
        name: input.name.trim(),
        username,
        email,
        phoneNumber: input.phoneNumber.trim(),
        passwordHash,
      });
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException("An account with that username or email already exists.");
      }
      throw error;
    }

    return this.createSession(user);
  }

  async login(input: LoginDto): Promise<AuthResult> {
    const identifier = input.usernameOrEmail.trim().toLowerCase();
    const user = await this.users.findOne({
      $or: [{ username: identifier }, { email: identifier }],
    }).select("+passwordHash").exec();

    if (!user) {
      await this.derivePasswordKey(input.password, Buffer.alloc(16));
      throw new UnauthorizedException("Invalid username/email or password.");
    }

    if (!(await this.verifyPassword(input.password, user.passwordHash))) {
      throw new UnauthorizedException("Invalid username/email or password.");
    }

    return this.createSession(user);
  }

  async getCurrentUser(token?: string): Promise<AuthUser> {
    const user = await this.getSessionUser(token);
    return this.toAuthUser(user);
  }

  async saveOnboardingProgress(token: string | undefined, input: SaveOnboardingProgressDto): Promise<AuthUser> {
    const user = await this.getSessionUser(token);
    if (user.onboardingCompletedAt) {
      throw new ConflictException("Onboarding is already complete for this account.");
    }

    const fieldsByStep: Record<string, Array<keyof SaveOnboardingProgressDto>> = {
      start: [],
      name: ["preferredName"],
      personalPlan: ["learningGoal"],
      level: ["englishLevel"],
      how: ["practiceStyle"],
      learningEfficiencyFocus: ["focusAreas"],
      why: ["motivation"],
      goodHands1: [],
      test: ["englishQuizAnswers", "englishQuizQuestionIndex"],
    };
    const allowedFields = fieldsByStep[input.step];
    if (!allowedFields) {
      throw new BadRequestException("Unknown onboarding step.");
    }

    const submittedFields = ([
      "preferredName",
      "learningGoal",
      "englishLevel",
      "practiceStyle",
      "focusAreas",
      "motivation",
      "englishQuizAnswers",
      "englishQuizQuestionIndex",
    ] as const).filter((field) => input[field] !== undefined);
    if (submittedFields.some((field) => !allowedFields.includes(field))) {
      throw new BadRequestException("Only values for the current onboarding step can be saved.");
    }
    if (input.step !== "test" && input.englishQuizQuestionIndex !== undefined) {
      throw new BadRequestException("Quiz question progress can only be saved on the English check step.");
    }

    const requiredFieldByStep: Partial<Record<string, keyof SaveOnboardingProgressDto>> = {
      name: "preferredName",
      personalPlan: "learningGoal",
      level: "englishLevel",
      how: "practiceStyle",
      learningEfficiencyFocus: "focusAreas",
      why: "motivation",
      test: "englishQuizAnswers",
    };
    const requiredField = requiredFieldByStep[input.step];
    if (requiredField && input[requiredField] === undefined) {
      throw new BadRequestException("Complete this step before continuing.");
    }

    const now = new Date();
    const update: Partial<User> = {
      onboardingCurrentStep: input.step,
      onboardingStartedAt: user.onboardingStartedAt ?? now,
    };
    if (input.preferredName !== undefined) update.preferredName = input.preferredName;
    if (input.learningGoal !== undefined) update.learningGoal = input.learningGoal;
    if (input.englishLevel !== undefined) update.englishLevel = input.englishLevel;
    if (input.practiceStyle !== undefined) update.practiceStyle = input.practiceStyle;
    if (input.focusAreas !== undefined) update.focusAreas = input.focusAreas;
    if (input.motivation !== undefined) update.motivation = input.motivation;
    if (input.englishQuizAnswers !== undefined) update.englishQuizAnswers = input.englishQuizAnswers;
    if (input.englishQuizQuestionIndex !== undefined) update.englishQuizQuestionIndex = input.englishQuizQuestionIndex;

    const updatedUser = await this.users.findByIdAndUpdate(user._id, { $set: update }, {
      new: true,
      runValidators: true,
    }).exec();
    if (!updatedUser) {
      throw new UnauthorizedException("This account is no longer available.");
    }
    return this.toAuthUser(updatedUser);
  }

  async completeOnboarding(token: string | undefined, input: CompleteOnboardingDto): Promise<{ user: AuthUser; englishQuizScore: number }> {
    const sessionUser = await this.getSessionUser(token);
    const now = new Date();
    const correctAnswers = [1, 0, 1, 2, 0];
    const englishQuizScore = input.englishQuizAnswers.reduce(
      (score, answer, index) => score + (answer === correctAnswers[index] ? 1 : 0),
      0,
    );
    const user = await this.users.findByIdAndUpdate(sessionUser._id, {
      $set: {
        onboardingCompletedAt: now,
        onboardingCurrentStep: "complete",
        preferredName: input.preferredName,
        learningGoal: input.learningGoal,
        englishLevel: input.englishLevel,
        practiceStyle: input.practiceStyle,
        focusAreas: input.focusAreas,
        motivation: input.motivation,
        englishQuizScore,
        englishQuizAnswers: input.englishQuizAnswers,
        englishQuizCompletedAt: now,
      },
    }, { new: true, runValidators: true }).exec();

    if (!user) {
      throw new UnauthorizedException("This account is no longer available.");
    }
    return { user: this.toAuthUser(user), englishQuizScore };
  }

  async logout(token?: string): Promise<void> {
    if (token) {
      await this.sessions.deleteOne({ tokenHash: this.hashToken(token) }).exec();
    }
  }

  private async createSession(user: UserDocument): Promise<AuthResult> {
    const sessionToken = randomBytes(32).toString("base64url");
    await this.sessions.create({
      userId: user._id,
      tokenHash: this.hashToken(sessionToken),
      expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
    });

    const authUser = this.toAuthUser(user);
    return { user: authUser, sessionToken, requiresOnboarding: authUser.requiresOnboarding };
  }

  private async getSessionUser(token?: string): Promise<UserDocument> {
    if (!token) {
      throw new UnauthorizedException("Sign in to continue.");
    }

    const session = await this.sessions.findOne({
      tokenHash: this.hashToken(token),
      expiresAt: { $gt: new Date() },
    }).exec();

    if (!session) {
      throw new UnauthorizedException("Your session has expired. Please sign in again.");
    }
    // whoever learns every week stays signed in; the cookie gets its new date in GET /auth/me
    if (session.expiresAt.getTime() < Date.now() + SESSION_LIFETIME_MS - DAY_MS) {
      await this.sessions.updateOne({ _id: session._id }, { $set: { expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS) } }).exec();
    }

    const user = await this.users.findById(session.userId).exec();
    if (!user) {
      throw new UnauthorizedException("This account is no longer available.");
    }
    return user;
  }

  private toAuthUser(user: UserDocument): AuthUser {
    return {
      id: user._id.toString(),
      name: user.name,
      username: user.username,
      email: user.email,
      phoneNumber: user.phoneNumber,
      requiresOnboarding: !user.onboardingCompletedAt,
      onboarding: {
        currentStep: user.onboardingCurrentStep,
        startedAt: user.onboardingStartedAt,
        preferredName: user.preferredName,
        learningGoal: user.learningGoal,
        englishLevel: user.englishLevel,
        practiceStyle: user.practiceStyle,
        focusAreas: user.focusAreas ?? [],
        motivation: user.motivation,
        englishQuizAnswers: user.englishQuizAnswers ?? [],
        englishQuizQuestionIndex: user.englishQuizQuestionIndex ?? 0,
      },
    };
  }

  private hashToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }

  private async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16);
    const key = await this.derivePasswordKey(password, salt);
    return `scrypt$${SCRYPT_OPTIONS.N}$${SCRYPT_OPTIONS.r}$${SCRYPT_OPTIONS.p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
  }

  private async verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const [algorithm, n, r, p, saltValue, keyValue] = storedHash.split("$");
    if (
      algorithm !== "scrypt" ||
      Number(n) !== SCRYPT_OPTIONS.N ||
      Number(r) !== SCRYPT_OPTIONS.r ||
      Number(p) !== SCRYPT_OPTIONS.p ||
      !saltValue ||
      !keyValue
    ) {
      return false;
    }

    const salt = Buffer.from(saltValue, "base64url");
    const expectedKey = Buffer.from(keyValue, "base64url");
    if (salt.length !== 16 || expectedKey.length !== PASSWORD_KEY_LENGTH) {
      return false;
    }

    const actualKey = await this.derivePasswordKey(password, salt);
    return timingSafeEqual(actualKey, expectedKey);
  }

  private derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      scrypt(password, salt, PASSWORD_KEY_LENGTH, SCRYPT_OPTIONS, (error, key) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(key);
      });
    });
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
  }
}
