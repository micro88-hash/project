// Program sections for the AI Speaking page (10 sections, taken in order). The section content
// will be added when it is shared. Topics come from the conversation engine (ai-chat-api.ts).

export type ProgramSection = {
  id: string;
  title: string;
};

export const programSections: ProgramSection[] = Array.from({ length: 10 }, (_, index) => ({
  id: `section-${index + 1}`,
  title: `Section ${index + 1}`,
}));
