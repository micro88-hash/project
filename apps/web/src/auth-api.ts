import axios from "axios";
import { apiUrl } from "./config";

export type AuthUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  phoneNumber: string;
  requiresOnboarding: boolean;
  onboarding: OnboardingProgress;
};

export type OnboardingProgress = {
  currentStep: string | null;
  startedAt: string | null;
  preferredName: string | null;
  learningGoal: string | null;
  englishLevel: string | null;
  practiceStyle: string | null;
  focusAreas: string[];
  motivation: string | null;
  englishQuizAnswers: number[];
  englishQuizQuestionIndex: number;
};

export type AuthResult = {
  user: AuthUser;
  requiresOnboarding: boolean;
};

export type LoginCredentials = {
  usernameOrEmail: string;
  password: string;
};

export type RegistrationDetails = {
  name: string;
  username: string;
  email: string;
  phoneNumber: string;
  password: string;
};

export async function loginAccount(credentials: LoginCredentials): Promise<AuthResult> {
  const { data } = await axios.post<AuthResult>(`${apiUrl}/auth/login`, credentials, { withCredentials: true });
  return data;
}

export async function registerAccount(details: RegistrationDetails): Promise<AuthResult> {
  const { data } = await axios.post<AuthResult>(`${apiUrl}/auth/register`, details, { withCredentials: true });
  return data;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const { data } = await axios.get<{ user: AuthUser }>(`${apiUrl}/auth/me`, { withCredentials: true });
  return data.user;
}

export async function logoutAccount(): Promise<void> {
  await axios.post(`${apiUrl}/auth/logout`, {}, { withCredentials: true });
}

export type OnboardingAnswers = {
  preferredName: string;
  learningGoal: string;
  englishLevel: string;
  practiceStyle: string;
  focusAreas: string[];
  motivation: string;
  englishQuizAnswers: number[];
};

export async function completeOnboarding(answers: OnboardingAnswers): Promise<{ user: AuthUser; englishQuizScore: number }> {
  const { data } = await axios.post<{ user: AuthUser; englishQuizScore: number }>(`${apiUrl}/auth/onboarding`, answers, { withCredentials: true });
  return data;
}

export type OnboardingStep =
  | "start"
  | "name"
  | "personalPlan"
  | "level"
  | "how"
  | "learningEfficiencyFocus"
  | "why"
  | "goodHands1"
  | "test";

export type OnboardingProgressUpdate = {
  step: OnboardingStep;
  preferredName?: string;
  learningGoal?: string;
  englishLevel?: string;
  practiceStyle?: string;
  focusAreas?: string[];
  motivation?: string;
  englishQuizAnswers?: number[];
  englishQuizQuestionIndex?: number;
};

export async function saveOnboardingProgress(update: OnboardingProgressUpdate): Promise<AuthUser> {
  const { data } = await axios.patch<{ user: AuthUser }>(
    `${apiUrl}/auth/onboarding/progress`,
    update,
    { withCredentials: true },
  );
  return data.user;
}

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) {
      return message.join(" ");
    }
    if (typeof message === "string") {
      return message;
    }
    if (!error.response) {
      return "Could not connect to Lola Speak. Check that the API is running and try again.";
    }
  }
  return "Something went wrong. Please try again.";
}
