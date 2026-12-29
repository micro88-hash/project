/** The sounds of a phrase: what the pronunciation pages show of a score. */
import type { TranscriptionElementInfo } from '@lolaspeak/data';
import type { ProcessedScore } from '@lolaspeak/speech';

/** StringExt.cleaned */
export const cleaned = (s: string | null | undefined) => (s ?? '').replace(/[ˈˌ()]/g, '').replace(/\s{2,}/g, ' ').trim();
/** The colored parts of a transcription. */
export const spansOf = (s: ProcessedScore) => [...s.good.map((x) => ({ ...x, className: 'good' })), ...s.weak.map((x) => ({ ...x, className: 'weak' })), ...s.bad.map((x) => ({ ...x, className: 'bad' }))];

type Color = 'bad' | 'weak' | 'good' | '';
interface Sound { symb: string; example: string | null; start: number; end: number; color: Color }
export interface Part { word: string; transcription: string; start: number; sounds: Sound[] }

/** The words of a phrase with their sounds, and how each was said. When words and transcription do not go together ("in 1900") the phrase stays whole. */
export function partsOf(text: string, result: ProcessedScore, elements: TranscriptionElementInfo[]): Part[] {
  const byLength = [...elements].sort((a, b) => b.symb.length - a.symb.length), all = result.transcription;
  const inside = (list: ProcessedScore['bad'], from: number, to: number) => list.some((x) => x.start < to && x.end > from);
  const part = (word: string, start: number, transcription: string): Part => {
    const sounds: Sound[] = [];
    for (let i = 0; i < transcription.length;) {
      const rest = transcription.slice(i);
      if (/^[.\s]/.test(rest)) { i++; continue; }
      const e = byLength.find((x) => rest.toLowerCase().startsWith(x.symb.toLowerCase())), symb = e ? rest.slice(0, e.symb.length) : /^.[ː̬]*/u.exec(rest)![0];
      const from = start + i, to = from + symb.length;
      sounds.push({ symb, example: e?.example ?? null, start: from, end: to, color: inside(result.bad, from, to) ? 'bad' : inside(result.weak, from, to) ? 'weak' : inside(result.good, from, to) ? 'good' : '' });
      i += symb.length;
    }
    return { word, transcription, start, sounds };
  };
  const words = text.trim().replace(/[.,:;?!]/g, '').split(' ').filter(Boolean), pieces = all.split(' ');
  if (words.length !== pieces.length) return [part(text.trim(), 0, all)];
  let at = 0;
  return pieces.map((x, i) => { const p = part(words[i]!, at, x); at += x.length + 1; return p; });
}
