import axios from "axios";
import { apiUrl } from "./config";

export type ChatTopic = { id: string; name: string; description: string; scenarioCount: number; completedScenarios: number };

export type GrammarIssue = {
  ruleId: string;
  ruleName: string;
  errorType: string;
  original: string;
  replacement: string;
  explanation: string;
  minor: boolean;
};

export type GrammarCorrection = { original: string; corrected: string; natural: string; issues: GrammarIssue[] };

export type ChatMessage = {
  id: string;
  fromUser: boolean;
  text: string;
  correction: GrammarCorrection | null;
  highlights: Array<{ word: string; start: number; end: number }>;
  suggestions: string[];
  createdAt: string;
};

export type ChatConversation = {
  id: string;
  title: string;
  topics: string[];
  currentTopic: string;
  level: string;
  ended: boolean;
  learnerTurns: number;
  corrections: number;
  newWords: number;
  updatedAt: string;
};

export type ChatSummary = { learnerTurns: number; corrections: number; newWords: number; topics: string[] };
export type EngineStatus = { ready: boolean; semanticModel: boolean; grammarModel: string | null; error: string | null };

const options = { withCredentials: true };

export async function getChatStatus(): Promise<EngineStatus> {
  return (await axios.get<EngineStatus>(`${apiUrl}/ai-chat/status`, options)).data;
}

export async function getChatTopics(): Promise<ChatTopic[]> {
  return (await axios.get<{ topics: ChatTopic[] }>(`${apiUrl}/ai-chat/topics`, options)).data.topics;
}

export async function getRecentConversations(limit = 5): Promise<ChatConversation[]> {
  return (await axios.get<{ conversations: ChatConversation[] }>(`${apiUrl}/ai-chat/conversations`, { ...options, params: { limit } })).data.conversations;
}

export async function startConversation(topicId: string) {
  return (await axios.post<{ conversation: ChatConversation; messages: ChatMessage[] }>(`${apiUrl}/ai-chat/conversations`, { topicId }, options)).data;
}

export async function getConversation(id: string) {
  return (await axios.get<{ conversation: ChatConversation; messages: ChatMessage[] }>(`${apiUrl}/ai-chat/conversations/${id}`, options)).data;
}

export async function sendChatMessage(id: string, text: string) {
  return (await axios.post<{ conversation: ChatConversation; messages: ChatMessage[]; summary: ChatSummary | null }>(
    `${apiUrl}/ai-chat/conversations/${id}/messages`, { text }, options,
  )).data;
}

export async function endConversation(id: string) {
  return (await axios.post<{ conversation: ChatConversation }>(`${apiUrl}/ai-chat/conversations/${id}/end`, {}, options)).data;
}

/** Icons for the engine's 20 topics (emoji that render on Windows 10, Linux and macOS). */
export const topicEmoji: Record<string, string> = {
  daily_life: "🏠",
  family: "👪",
  friends: "👫",
  work: "💼",
  business: "📈",
  shopping: "🛍️",
  restaurants: "🍽️",
  travel: "✈️",
  technology: "💻",
  education: "🎓",
  health: "🏃",
  entertainment: "🎬",
  hobbies: "🎨",
  sports: "⚽",
  weather: "⛅",
  relationships: "💞",
  personal_development: "🌱",
  job_interviews: "🤝",
  money: "💰",
  free: "💬",
};
