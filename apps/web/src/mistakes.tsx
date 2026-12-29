/** What was wrong in a sentence, and how it is said better. Port of GrammarDetailsActivity; its written explanations come from a server and are left out offline. */
import type { GrammarResult } from '@lolaspeak/data';
import type { ReactNode } from 'react';
import { t } from './i18n.ts';
import { AddWordsButton } from './screens/collections.tsx';
import { SayButton, Sheet } from './ui.tsx';

interface Range { start: number; end: number }
export const right = (g: GrammarResult) => !g.inserts?.length && !g.deletions?.length && !g.replaces?.length;
/** The words of a sentence with its changed ones colored. */
export function Diff({ text, ranges, className }: { text: string; ranges: Range[]; className: string }) {
  return <>{text.trim().split(/\s+/).map((w, i) => <span key={i} className={ranges.some((r) => i >= r.start && i < r.end) ? className : ''}>{w} </span>)}</>;
}
export const wrongWords = (g: GrammarResult): Range[] => [...(g.deletions as { recognized: Range }[] ?? []), ...(g.replaces as { recognized: Range }[] ?? [])].map((x) => x.recognized);
export const betterWords = (g: GrammarResult): Range[] => [...(g.inserts as { improved: Range }[] ?? []), ...(g.replaces as { improved: Range }[] ?? [])].map((x) => x.improved);

export function GrammarSheet({ said, grammar: g, target, voice, theory, onClose }: { said: string; grammar: GrammarResult; target?: string | null; voice: string; theory?: ReactNode; onClose: () => void }) {
  return (
    <Sheet title={t('chats.conversation.free.speaking.grammar.details.header')} onClose={onClose}>
      <div className="card"><p className="muted small">{t('screen.study.buddy.your.phrase')}</p><p className="strong"><Diff text={said} ranges={wrongWords(g)} className="bad" /></p></div>
      {!right(g) && <div className="card"><p className="muted small">{t('chats.conversation.free.speaking.grammar.details.subtitle')}</p><div className="row"><p className="strong grow"><Diff text={g.corrected_sentence ?? ''} ranges={betterWords(g)} className="good" /></p><SayButton text={g.corrected_sentence ?? ''} voice={voice} /><AddWordsButton text={g.corrected_sentence ?? ''} /></div></div>}
      {target && <div className="card"><div className="row"><div className="grow"><p className="muted small">{t('chats.conversation.guided.speaking.meaning')} · {Math.round((g.similarity ?? 0) * 100)}%</p><p className="strong">{target}</p></div><SayButton text={target} voice={voice} /><AddWordsButton text={target} /></div></div>}
      {g.nativeness?.native_phrase && g.nativeness.native_phrase !== g.corrected_sentence && <div className="card"><p className="muted small">{t('chats.conversation.free.speaking.nativeness')}</p><p className="strong">{g.nativeness.native_phrase}</p></div>}
      {theory && <div className="row middle">{theory}</div>}<button className="btn block" onClick={onClose}>{t('common.continue')}</button>
    </Sheet>);
}
