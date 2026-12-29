/**
 * Study Buddy, a hands-free practice by ear. Port of StudyBuddyActivity and StudyBuddyRewardActivity. On Android a server makes the tasks, so its
 * offline app hides it; here they come from new words, the learner's words and a phrase pack of the level.
 */
import type { GrammarResult } from '@lolaspeak/data';
import { heardWords, speechText, stopPlaying, transcribe, warmUp } from '@lolaspeak/speech';
import { useEffect, useRef, useState } from 'react';
import { backend } from '../backend.ts';
import { english, t } from '../i18n.ts';
import { GrammarSheet } from '../mistakes.tsx';
import { ReportButton } from '../report.tsx';
import { askMicrophone, flame, oops, useSpeaking } from '../speaking.tsx';
import { Icon, Loading, Page, ScoreRing, sayText, Segments, toast, useBack, useLoad, usePracticeTime, useStopSound } from '../ui.tsx';
import { AddWordsButton } from './collections.tsx';

interface Task {
  kind: 'word' | 'phrase'; id: number; /** A word that is practiced already. */ learning: boolean; question: string; answer: string;
  tries: number; hint: boolean; answered: boolean; right: boolean; said: string; grammar: GrammarResult | null;
}
/** `say`: what the buddy tells between the tasks. */
type Step = Task | { say: 'welcome' | 'new' | 'mine' | 'phrases' | 'finish' };
const some = <T,>(list: T[], n: number): T[] => list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
const SIMILAR = 0.7; // StudyBuddyConfig.similaritySensitivity
const SHORT = 1000, NORMAL = 2000, LONG = 3000, VOICE = { voice: 'FEMALE' }; // STATE_TRANSITION_TIMEOUT_*
const fresh = { tries: 0, hint: false, answered: false, right: false, said: '', grammar: null };

async function makeTasks(): Promise<Task[]> {
  const [mine, unknown, level, { packs }] = await Promise.all([backend.words.getWords('IN_PROGRESS', null), backend.words.getWordsToLearn(), backend.state.englishLevel(), backend.speak.getPhrasePacks()]);
  const pack = some(packs.filter((p) => p.level === level && p.total >= 3), 1)[0] ?? packs[0], phrases = pack ? (await backend.speak.getPhrasesByPack(pack.id)).phrases : [];
  const known = some(mine.words.filter((w) => w.description), 3), words = [...unknown.filter((w) => w.description).slice(0, 5 - known.length).map((w) => [w, false] as const), ...known.map((w) => [w, true] as const)];
  return [...words.map(([w, learning]): Task => ({ kind: 'word', id: w.id, learning, question: w.description, answer: w.word, ...fresh })), ...some(phrases, 4).map((p): Task => ({ kind: 'phrase', id: p.info.id, learning: false, question: p.info.text, answer: p.info.text, ...fresh }))];
}
/** `first`: not when the learner goes on or tries again. */
function stepsOf(tasks: Task[], first: boolean): Step[] {
  const part = (say: 'new' | 'mine' | 'phrases', always: boolean, of: (x: Task) => boolean): Step[] => { const list = tasks.filter(of).map((x) => ({ ...x, ...fresh })); return list.length ? [...(first || always ? [{ say }] : []), ...list] : []; };
  return [...(first ? [{ say: 'welcome' as const }] : []), ...part('new', true, (x) => x.kind === 'word' && !x.learning), ...part('mine', false, (x) => x.learning), ...part('phrases', true, (x) => x.kind === 'phrase'), ...(first ? [{ say: 'finish' as const }] : [])];
}

export function BuddyPage() {
  const back = useBack('/speak'), { data, error } = useLoad(makeTasks, []), [tasks, setTasks] = useState<Task[] | null>(null);
  const [view, setView] = useState<'start' | 'practice' | 'reward'>('start'), [steps, setSteps] = useState<Step[]>([]), [round, setRound] = useState(0);
  usePracticeTime(); useStopSound();
  useEffect(() => { void warmUp.speech().catch(console.error); }, []);
  const now = tasks ?? data;
  if (!now) return <Page back title={t('screen.study.buddy.title')}><Loading error={error} /></Page>;
  const begin = async (list: Task[], first = false) => {
    if (!(await askMicrophone())) { toast(t('web.mic.denied')); return; }
    setTasks(list); setSteps(stepsOf(list, first)); setRound(round + 1); setView('practice');
  };
  if (view === 'practice') return <Practice key={round} steps={steps} onClose={back} onEnd={() => setView('reward')} />;
  if (view === 'reward') return <Reward tasks={steps.filter((x): x is Task => 'kind' in x && x.answered)} onAgain={() => void begin(now)} onNext={() => void makeTasks().then(begin)} onClose={back} />;
  return (
    <Page fill back title={t('screen.study.buddy.title')}><div className="center col" style={{ margin: 'auto', alignItems: 'center' }}><Icon name="ic_ai_stars_gradient_48" size={64} /><h1>{t('onboarding.short.feedback.title')}</h1><p className="muted">{t('onboarding.short.feedback.subtitle')}</p></div>
      <div className="bottom"><button className="btn block" autoFocus disabled={!now.length} onClick={() => void begin(now, true)}>{t('personalizing.button.start')}</button></div></Page>);
}

type Phase = 'asking' | 'listening' | 'result' | 'correcting' | 'paused';
function Practice({ steps, onEnd, onClose }: { steps: Step[]; onEnd: () => void; onClose: () => void }) {
  const [index, setIndex] = useState(0), [phase, setPhase] = useState<Phase>('asking'), [shown, setShown] = useState(false), [details, setDetails] = useState(false);
  /** Whatever waits or plays belongs to a run; the next one ends it. */
  const run = useRef(0), timer = useRef(0), at = useRef(0), step = steps[index]!, task = 'kind' in step ? step : null, all = steps.filter((x) => 'kind' in x);
  const speaking = useSpeaking(async (pcm) => {
    const mine = run.current, s = steps[at.current] as Task, said = (await transcribe(pcm)).trim();
    const g = s.kind === 'phrase' && said ? JSON.parse((await speechText()).compare(said, s.answer, false, null)) as GrammarResult : null;
    if (run.current !== mine) return;
    Object.assign(s, { said, grammar: g, answered: true, right: s.kind === 'phrase' ? (g?.similarity ?? 0) >= SIMILAR : !!said && (heardWords(said, s.answer).every(Boolean) || said.toLowerCase().includes(s.answer.toLowerCase())) });
    setPhase('result'); if (s.right) flame(); else oops();
    later(s.right || s.kind === 'word' ? NORMAL : LONG, () => { if (s.right || s.tries) forward(); else void correct(s); });
  });
  const halt = () => { run.current++; clearTimeout(timer.current); stopPlaying(); speaking.cancel(); };
  const later = (ms: number, next: () => void) => { timer.current = window.setTimeout(next, ms); };
  /** Asks, then the microphone opens by itself. After a mistake (`again`) only the microphone. */
  const begin = async (i: number, again = false): Promise<void> => {
    halt(); const mine = run.current, s = steps[i];
    if (!s) { onEnd(); return; }
    at.current = i; setIndex(i); setShown(false); setPhase('asking');
    if ('say' in s) { await sayText(english(`web.buddy.say.${s.say}`), VOICE); if (run.current === mine) void begin(i + 1); return; }
    s.answered = false;
    if (!again) { await sayText(s.question, VOICE); if (run.current !== mine) return; }
    setPhase('listening'); await speaking.start({ maxMs: Math.ceil(s.answer.length / 10) * 1000 + 6000, endOfSpeechMs: s.kind === 'word' ? 1800 : 2500 });
    if (run.current === mine && !s.answered) setPhase('paused'); // nothing was recorded
  };
  /** The right answer, then it is the learner's turn again: once. */
  const correct = async (s: Task) => { const mine = run.current; setPhase('correcting'); await sayText(s.answer, VOICE); if (run.current === mine) later(SHORT, () => { s.tries++; void begin(at.current, true); }); };
  const forward = () => { const s = steps[at.current]; if (s && 'kind' in s && s.answered) void save(s); void begin(at.current + 1); };
  const pause = () => { halt(); setPhase('paused'); };
  const resume = () => { if (!task) { void begin(index + 1); return; } if (!task.answered) { void begin(index); return; } if (task.right || task.tries) forward(); else { task.tries++; void begin(index); } };
  const hint = () => { pause(); task!.hint = true; setShown(true); void sayText(task!.answer, VOICE); };
  const first = useRef(begin); first.current = begin; const stop = useRef(pause); stop.current = pause;
  useEffect(() => {
    void first.current(0);
    const hide = () => { if (document.hidden) stop.current(); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); run.current++; clearTimeout(timer.current); };
  }, []);
  const paused = phase === 'paused', open = phase === 'listening' && speaking.state !== 'checking', over = !!task?.answered && (phase === 'result' || (paused && !shown));
  const answer = !task ? '' : phase === 'correcting' || (paused && (shown || (task.answered && (task.right || task.kind === 'word')))) ? task.answer : over ? (task.kind === 'word' ? (task.right ? task.answer : '') : task.said) : '';
  const color = over && phase === 'result' ? (task.right ? 'good' : 'bad') : over && !task.right && task.kind === 'phrase' ? 'bad' : '';
  return (
    <Page fill back={onClose} title={t('screen.study.buddy.title')} right={<ReportButton where="buddy" what={() => { pause(); return task?.answer ?? ''; }} />}>
      <span className={`buddy-light${phase === 'asking' || phase === 'correcting' ? ' on' : ''}`} aria-hidden /><div style={{ visibility: task ? 'visible' : 'hidden' }}><Segments total={all.length} done={task ? all.indexOf(task) + 1 : 0} /></div>
      <div className="buddy" key={index} aria-live="polite">
        {'say' in step ? <h1 className="appear">{t(`web.buddy.say.${step.say}`)}</h1> : <><p className="muted">{t(step.kind === 'word' ? 'web.buddy.listen' : 'web.buddy.repeat')}</p>{step.kind === 'word' && <h2>{step.question}</h2>}</>}
        {answer && <p className={`buddy-answer ${color}`}>{answer}</p>}
        {task && phase === 'result' && <Icon name={task.right ? 'ic_green_tick_in_circle_56' : 'ic_red_cross_in_circle_56'} size={56} />}
        {task?.grammar && !task.right && over && <button className="btn second" onClick={() => { pause(); setDetails(true); }}><Icon name="glasses" size={20} />{t('screen.study.buddy.mistake.details')}</button>}
        {task && paused && answer && !color && <span className="btn second as-text"><AddWordsButton text={task.answer} quick={task.kind === 'word'} />{t('screen.study.buddy.add.to.favorites')}</span>}</div>
      <div className="buddy-mic">{open && <button className="listening" aria-label={t('web.recording')} onClick={speaking.stop}><i style={{ transform: `scale(${1 + Math.min(1, speaking.level * 2.5) * 0.7})` }} /><Icon name="ic_mic_40_white" size={40} /></button>}{phase === 'listening' && !open && <span className="spinner" />}</div>
      <div className="bottom buddy-deck"><span>{task && (paused && answer && !color ? <button aria-label={t('screen.watch.header.play')} onClick={() => void sayText(task.answer, VOICE)}><Icon name="ic_speaker_round_bg_68" size={68} /></button> : !task.answered && <button aria-label={t('chats.conversation.guided.speaking.meaning.hint')} title={t('chats.conversation.guided.speaking.meaning.hint')} onClick={hint}><Icon name="ic_hint_round_bg_68" size={68} /></button>)}</span>
        <button autoFocus aria-label={t(paused ? 'common.continue' : 'web.pause')} title={t(paused ? 'common.continue' : 'web.pause')} onClick={paused ? resume : pause}><Icon name={paused ? 'gradient_button_play' : 'ic_pause_round_bg_68'} size={68} /></button>
        <span>{paused && task && <button className="btn text" onClick={() => { task.answered = false; forward(); }}>{t('common.skip')}</button>}</span></div>
      {details && task?.grammar && <GrammarSheet said={task.said} grammar={task.grammar} target={task.answer} voice="FEMALE" onClose={() => setDetails(false)} />}</Page>);
}
/** A practiced word gets its result. A new one is known when it was right at once and without help; otherwise it joins the learner's words. */
async function save(s: Task): Promise<void> {
  if (s.kind !== 'word') return;
  if (!s.learning && s.right && !s.tries && !s.hint) await backend.words.saveSelectedWords([{ id: s.id, skipped: true }]);
  else await backend.words.saveWordsPracticeResult({ wordId: s.id, trainTotal: 1, mistakeTotal: s.learning && s.right ? 0 : 1 });
}

function Reward({ tasks, onAgain, onNext, onClose }: { tasks: Task[]; onAgain: () => void; onNext: () => void; onClose: () => void }) {
  const good = tasks.filter((x) => x.right), bad = tasks.filter((x) => !x.right), groups = [[true, good], [false, bad]] as const, last = bad.length ? bad : good;
  return (
    <Page fill back={onClose} title={t('screen.study.buddy.reward.title')} right={<ReportButton where="buddy" what={() => ''} />}>
      <div className="center" style={{ margin: '20px auto 28px' }}><ScoreRing percent={tasks.length ? Math.round((good.length / tasks.length) * 100) : 0} ms={2100} size={180} label={t('screen.reward.practice.correct')} /></div>
      <div className="col">{groups.map(([ok, list]) => list.length > 0 && <details key={String(ok)} className={`buddy-group ${ok ? 'good' : 'bad'}`} open={list === last}><summary><Icon name={ok ? 'ic_green_tick_in_circle_56' : 'ic_red_cross_in_circle_56'} size={24} /><b className="grow">{t(ok ? 'screen.study.buddy.result.correct' : 'screen.study.buddy.result.incorrect')}</b><b>{list.length}</b></summary>{list.map((x) => <p key={`${x.kind}${x.id}`}>{x.kind === 'phrase' && x.right ? x.said : x.answer}</p>)}</details>)}</div>
      <div className="bottom"><button className="btn second block" onClick={onAgain}><Icon name="ic_try_again" />{t('common.try.again')}</button><button className="btn block" autoFocus onClick={onNext}>{t('screen.study.buddy.next.practice')}</button></div></Page>);
}
