// The engine's JSON protocol (engine-api EngineProtocol.kt / DialogueModels.kt in the Android
// project). Only the fields the API reads are typed; the rest passes through untouched.

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type MemoryType = "NAME" | "INTEREST" | "DISLIKE" | "FACT" | "EXPERIENCE" | "PLAN";
export type VocabStatus = "NEW" | "LEARNING" | "FAMILIAR" | "MASTERED";

export type EngineInfo = {
  implementation: string;
  semantic: boolean;
  loadMillis: number;
  precomputedVectors: number;
  computedVectors: number;
  grammarModel: string | null;
  contentProblems: string[];
  semanticError: string | null;
  grammarError: string | null;
};

export type EngineSettings = {
  level?: CefrLevel;
  correctionFrequency?: "OFF" | "LOW" | "MEDIUM" | "ALWAYS";
  complexity?: "SIMPLE" | "BALANCED" | "RICH";
  difficulty?: "EASY" | "NORMAL" | "CHALLENGING";
  sessionLength?: number;
  showMinorCorrections?: boolean;
  aiGrammar?: boolean;
};

export type MemoryItem = {
  key: string;
  type: MemoryType;
  value: string;
  entityId?: string | null;
  category?: string | null;
  topic?: string | null;
  sessionId?: string;
  createdDay?: number;
  lastUsedDay?: number;
  mentions?: number;
  confidence?: number;
};

export type LearnerContext = {
  settings: EngineSettings;
  userName: string | null;
  memories: MemoryItem[];
  questionHistory: Record<string, { lastEpochDay: number; count: number }>;
  scenarioHistory: Record<string, number>;
  vocabulary: Record<string, VocabStatus>;
  frequentErrors: string[];
  conversationCount: number;
};

export type SessionParams = {
  topics: string[];
  epochDay: number;
  hourOfDay: number;
  sessionIndexToday: number;
  userSeed: number;
  sessionId: string;
};

/** Opaque to the API: stored after every turn and sent back on the next one. */
export type SessionState = { sessionId: string; currentTopic: string; turn: number; ended: boolean } & Record<string, unknown>;

export type VocabHighlight = { word: string; start: number; end: number };

export type GrammarIssue = {
  ruleId: string;
  ruleName: string;
  errorType: string;
  original: string;
  replacement: string;
  explanation: string;
  confidence: number;
  minor: boolean;
  level: CefrLevel;
};

export type GrammarCorrection = { original: string; corrected: string; natural: string; issues: GrammarIssue[] };

export type TurnResult = {
  state: SessionState;
  message: { text: string; highlights: VocabHighlight[] };
  correction: GrammarCorrection | null;
  newMemories: MemoryItem[];
  usedMemoryKeys: string[];
  askedQuestionId: string | null;
  vocabulary: string[];
  introducedWord: string | null;
  suggestions: string[];
  stages: string[];
  completedScenario: string | null;
  ended: boolean;
  summary: { learnerTurns: number; corrections: number; newWords: number; topics: string[] } | null;
};
