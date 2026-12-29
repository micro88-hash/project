/** From answers to levels: the calculations of LanguageTestInteractor and LevelCheckInteractor. */
export type Cefr = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

/** Vocabulary size and the next milestone, from the first six known words, the hard ones first. */
export function vocabularySize(known: [advanced: number, intermediate: number, beginner: number]): [number, number] | null {
  if (known[0] + known[1] + known[2] < 2) return null;
  const a = Math.min(6, known[0]), i = Math.min(6 - a, known[1]), b = Math.min(6 - a - i, known[2]);
  if (a === 6) return [6000, 6250];
  if (a >= 4) return [5000, 5250];
  if (a >= 2) return [4000, 4250];
  if (a === 1 || i >= 4) return [3500, 3750];
  if (i >= 2) return [2500, 2750];
  if (i === 1 || b >= 4) return [1500, 1600];
  return b >= 2 ? [500, 600] : null;
}
/** The level that the right answers of the grammar test show, and the next one. */
export const grammarLevel = (correct: number): [string, string] => (correct <= 4 ? ['A1', 'A2'] : correct <= 6 ? ['A2', 'B1'] : correct === 7 ? ['B1', 'B2'] : correct <= 10 ? ['B2', 'C1'] : ['C1', 'C1+']);
/** Seconds for right answers: better than how many percent of the learners. */
export const betterThan = (score: number) => (score < 40 ? 97 : score < 60 ? 89 : score < 70 ? 79 : score <= 120 ? 69 : null);
/** The level of the app for a level of the check. */
export const appLevel = (cefr: Cefr) => (cefr === 'A1' || cefr === 'A2' ? 'BEGINNER' : cefr === 'B1' ? 'INTERMEDIATE' : 'ADVANCED');
/** The highest level with at least half of its questions right, together with every level below it. */
export function cefrOf(questions: { id: number; cefr: string }[], correct: Set<number>): Cefr {
  if (questions.every((q) => correct.has(q.id))) return 'C1';
  let level: Cefr = 'A1';
  for (const tier of ['A1', 'A2', 'B1', 'B2'] as const) {
    const all = questions.filter((q) => q.cefr === tier);
    if (all.filter((q) => correct.has(q.id)).length * 2 < all.length) break;
    if (all.length) level = tier;
  }
  return level;
}
