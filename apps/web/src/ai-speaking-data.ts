// Content for the AI Speaking page.
// Program: 10 sections, taken in order. By Topic: 20 topics, each with role-play scenarios.
// Only the entries visible in the Android app screens are filled in so far; the full
// topic and scenario lists will be added when the content is shared.

export type ProgramSection = {
  id: string;
  title: string;
};

export type SpeakingScenario = {
  id: string;
  title: string;
  /** Character the learner talks to. `image` is a file in /assets/lolaspeak/. */
  partner: { name: string; image?: string };
};

export type SpeakingTopic = {
  id: string;
  title: string;
  emoji: string;
  scenarios: SpeakingScenario[];
};

export const programSections: ProgramSection[] = Array.from({ length: 10 }, (_, index) => ({
  id: `section-${index + 1}`,
  title: `Section ${index + 1}`,
}));

export const speakingTopics: SpeakingTopic[] = [
  {
    id: "asking-for-help",
    title: "Asking For Help",
    emoji: "🙋",
    scenarios: [{ id: "directions-in-a-city", title: "Directions In a City", partner: { name: "Guide" } }],
  },
  { id: "dining", title: "Dining", emoji: "🍕", scenarios: [] },
  { id: "ielts-toefl", title: "IELTS / TOEFL", emoji: "📋", scenarios: [] },
  { id: "booking", title: "Booking", emoji: "🛎️", scenarios: [] },
  { id: "restaurants", title: "Restaurants", emoji: "☕", scenarios: [] },
];
