/** Turns the scores of the letters of a transcription into colors and a percentage. Port of PronunciationServiceType.kt. */
export interface PronunciationResponse {
  char_levels_probs: number[]; chars_per_second: number; fluency: number; intonation: number; pred: string;
  result: { word: string; probs: { prob: number; symb: string }[] }[];
}
export interface Span { start: number; end: number }
/** bad = not heard, weak = heard but unclear, good = right. (Kotlin: incorrectIndices, correctIndices, errorIndices.) */
export interface ProcessedScore { transcription: string; bad: Span[]; weak: Span[]; good: Span[]; score: number }

const SKIP = new Set(['.', '\u02C8', '\u02CC', '\u00B7']);

function merged(list: Span[]): Span[] {
  const out: Span[] = [];
  for (const s of list) {
    const last = out[out.length - 1];
    if (last && last.end === s.start) last.end = s.end; else out.push({ ...s });
  }
  return out;
}
const length = (list: Span[]) => list.reduce((n, s) => n + s.end - s.start, 0);

export function processScore(transcription: string, sensitivity: number, results: number[], targetSymbols: string[] = []): ProcessedScore {
  const bad: Span[] = [], weak: Span[] = [], good: Span[] = [];
  let at = 0, counted = 0;
  for (let i = 0; i < transcription.length; i++) { // UTF-16 units, as Kotlin
    const c = transcription[i]!;
    if (SKIP.has(c)) continue;
    const percent = Math.fround((results[at++] ?? 0) * 100);
    if (c === ' ') continue;
    counted++;
    (percent === 0 ? bad : percent < sensitivity ? weak : good).push({ start: i, end: i + 1 });
  }
  const all = { bad: merged(bad), weak: merged(weak), good: merged(good) };
  const targets = targetSymbols.flatMap((p) => [...transcription.matchAll(new RegExp(p, 'g'))].map((m) => ({ start: m.index, end: m.index + m[0].length })));
  if (!targets.length) return { transcription, ...all, score: counted ? (length(all.good) + length(all.weak) * 0.5) / counted * 100 : 0 };
  const only = (list: Span[]) => targets.flatMap((t) => list.filter((s) => s.start <= t.start && s.end >= t.end).map(() => t));
  const f = { bad: only(all.bad), weak: only(all.weak), good: only(all.good) };
  return { transcription, ...f, score: (length(f.good) + length(f.weak) * 0.5) / length(targets) * 100 };
}
