/** Word and grammar exercises. Port of WordsPracticeInteractor, its adapters and WordsRewardActivity. */
import type { Exercise, ExerciseOption, GrammarExercise, GrammarNext, PracticeStats, WordRow, WordsKind } from '@lolaspeak/data';
import { effect, heardWords, transcribe, warmUp } from '@lolaspeak/speech';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { wordsPracticed } from '../after.ts';
import { backend } from '../backend.ts';
import { Counter } from '../counter.tsx';
import { t, type TextKey } from '../i18n.ts';
import { ReportButton } from '../report.tsx';
import { END_OF_SPEECH_MS, phraseTimeout, settings } from '../settings.ts';
import { askMicrophone, cheer, Mic, oops, OwnVoice, useSpeaking } from '../speaking.tsx';
import { Confirm, Icon, Loading, Page, SayButton, sayText, ScoreRing, Segments, Sheet, useLoad, usePracticeTime, useStopSound } from '../ui.tsx';
import { grammarPath, TheoryLink } from './grammar.tsx';
import { useJourneyItem } from './journey.tsx';
import { WordState } from './words.tsx';

const NEXT_DELAY = 1200;
/** `final` false: a wrong answer that can be given again (speaking). */
type Answer = (correct: boolean, final?: boolean) => void;
/** Takes the open exercises that `test` finds out of the practice. */
type Drop<T> = (test: (item: T) => boolean) => void;
const shuffle = <T,>(list: T[]): T[] => list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

/** Runs through exercises; a right answer goes on by itself, after a wrong one the learner presses Next. */
export function Runner<T>({ items, repeatFrom, title, right, report, render, save, solution, onDone, onClose }: {
  items: T[]; repeatFrom?: number | undefined; title: string; right?: React.ReactNode; report: { where: string; what: (item: T) => string };
  render: (item: T, answer: Answer, answered: boolean | null, drop: Drop<T>) => React.ReactNode;
  save: (item: T, correct: boolean) => Promise<void>; solution: (item: T) => React.ReactNode; onDone: (correct: number, total: number) => void; onClose: () => void;
}) {
  const [list, setList] = useState(items), [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState<boolean | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const correct = useRef(new Set<T>()), timer = useRef(0), locked = useRef(false), repeated = useRef(false), top = useRef<HTMLDivElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { scrollTo(0, 0); }, [index]);
  const show = (at: number, all: T[]) => {
    clearTimeout(timer.current); locked.current = false;
    if (at >= all.length) { onDone(correct.current.size, all.length); return; }
    setAnswered(null); setIndex(at);
    if (repeatFrom !== undefined && !repeated.current && items.indexOf(all[at]!) >= repeatFrom) { repeated.current = true; setRepeat(true); }
  };
  const next = () => show(index + 1, list);
  const answer: Answer = (ok, final = true) => {
    if (locked.current) return;
    const item = list[index]!;
    locked.current = ok || final;
    setAnswered(ok);
    save(item, ok).catch(console.error);
    if (ok) { correct.current.add(item); cheer(); timer.current = window.setTimeout(next, NEXT_DELAY); } else { correct.current.delete(item); oops(); }
  };
  const drop: Drop<T> = (test) => { const rest = list.filter((x, i) => i < index || !test(x)); setList(rest); show(index, rest); };
  if (repeat) return <Repetition onStart={() => setRepeat(false)} />;
  const item = list[index];
  if (!item) return <Page title={title}><Loading /></Page>; // the last ones were taken out: the result comes
  return (
    <Page fill back={() => setLeaving(true)} title={title} right={<>{right}<ReportButton where={report.where} what={() => report.what(item)} /></>}>
      <Segments total={list.length} done={index + 1} />
      <div className="col grow" style={{ padding: '24px 0', gap: 20 }} key={items.indexOf(item)} ref={top}>{render(item, answer, answered, drop)}</div>
      <div className="bottom" style={{ minHeight: 84 }}>
        {answered === false && <><div className="verdict wrong" role="status"><b>{t('screen.unspeakable.modes.answer.incorrect')}</b>{solution(item) && <><p className="small">{t('screen.unspeakable.modes.answer.correct.answer')}</p><p className="strong">{solution(item)}</p></>}</div>
          <button className="btn block" autoFocus onClick={next}>{t('screen.practice.guide.control.next')}<Icon name="ic_arrow_back_white_24" size={20} style={{ transform: 'scaleX(-1)' }} /></button></>}
        {answered === true && <div className="verdict right strong" role="status">{t('screen.unspeakable.modes.answer.bravo')}</div>}
      </div>
      {leaving && <Confirm danger title={t('screen.practice.modal.exit.title')} yes={t('screen.practice.modal.exit.button.close')} onYes={onClose} onClose={() => setLeaving(false)} />}
    </Page>);
}
/** Why old words come again: words_spaced_repetition_modal.xml */
function Repetition({ onStart }: { onStart: () => void }) {
  const day = t('screen.unspeakable.spaced.repetition.day');
  return (
    <Page fill><div className="center col repetition"><h1 className="shine">{t('screen.unspeakable.spaced.repetition.title')}</h1><p>{t('screen.unspeakable.spaced.repetition.subtitle')}</p>
      <div className="graph"><img src="/img/spaced_repetition_graph.webp" alt="" /><img className="brain" src="/img/spaced_repetition_brain.webp" alt="" />
        {[1, 3, 7, 15].map((n) => <span key={n} className={`d${n}`}><b>{n}</b>{day}</span>)}<em className="first">{t('screen.unspeakable.spaced.repetition.new.word')}</em><em className="last">{t('screen.unspeakable.spaced.repetition.remembered')}</em></div>
      <p className="muted small">{t('screen.unspeakable.spaced.repetition.clarification')}</p></div>
      <div className="bottom"><button className="btn block" autoFocus onClick={onStart}>{t('screen.unspeakable.spaced.repetition.start')}</button></div></Page>);
}

function Choice({ options, label, isRight, onAnswer }: { options: ExerciseOption[]; label: (o: ExerciseOption) => string; isRight: (o: ExerciseOption) => boolean; onAnswer: Answer }) {
  const [picked, setPicked] = useState<ExerciseOption | null>(null);
  return <div className="options">{options.map((o) => (
    <button key={o.id} disabled={!!picked} className={`option${picked && isRight(o) ? ' right' : picked === o ? ' wrong' : ''}`} onClick={() => { setPicked(o); onAnswer(isRight(o)); void sayText(o.word); }}>{label(o)}</button>))}</div>;
}
/** Builds a sentence from its words. The chosen words can be dragged to another place; a long press (right click) says a word. */
function Puzzle({ e, onAnswer, answered }: { e: Exercise; onAnswer: Answer; answered: boolean | null }) {
  const [line, setLine] = useState<ExerciseOption[]>([]), [dragged, setDragged] = useState<ExerciseOption | null>(null);
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null), box = useRef<HTMLDivElement>(null);
  const target = e.sentence!.replace(/[!-&(-/:-@[-`{-~]/g, '').toLowerCase();
  const say = (o: ExerciseOption) => (x: React.MouseEvent) => { x.preventDefault(); press.current = null; setDragged(null); void sayText(o.word); };
  const move = (o: ExerciseOption) => (x: React.PointerEvent) => {
    const p = press.current; if (!p) return;
    if (!p.moved && Math.hypot(x.clientX - p.x, x.clientY - p.y) < 8) return;
    if (!p.moved) { p.moved = true; setDragged(o); }
    const over = [...box.current!.children].findIndex((c) => { const r = c.getBoundingClientRect(); return x.clientX >= r.left && x.clientX <= r.right && x.clientY >= r.top && x.clientY <= r.bottom; });
    if (over >= 0 && line[over] !== o) { const rest = line.filter((w) => w !== o); setLine([...rest.slice(0, over), o, ...rest.slice(over)]); }
  };
  return (
    <>
      <div className="tokens answer-line" ref={box}>{line.map((o) => <button key={o.id} className={`token${dragged === o ? ' dragged' : ''}`} disabled={answered !== null} onContextMenu={say(o)}
        onPointerDown={(x) => { press.current = { x: x.clientX, y: x.clientY, moved: false }; x.currentTarget.setPointerCapture(x.pointerId); }} onPointerMove={move(o)}
        onPointerUp={() => setDragged(null)} onPointerCancel={() => { press.current = null; setDragged(null); }} onClick={() => { const moved = press.current?.moved; press.current = null; if (!moved) setLine(line.filter((x) => x !== o)); }}>{o.word}</button>)}</div>
      <div className="tokens">{e.options.map((o) => <button key={o.id} className={`token${line.includes(o) ? ' used' : ''}`} disabled={answered !== null} onContextMenu={say(o)} onClick={() => setLine([...line, o])}>{o.word}</button>)}</div>
      {answered === null && <button className="btn block" style={{ marginTop: 'auto' }} disabled={line.length !== e.options.length} onClick={() => onAnswer(line.map((o) => o.word).join(' ').toLowerCase() === target)}>{t('common.check')}</button>}
    </>);
}
function Pairs({ e, onAnswer }: { e: Exercise; onAnswer: Answer }) {
  const meanings = useMemo(() => shuffle(e.options), [e]);
  const [left, setLeft] = useState<number | null>(null), [right, setRight] = useState<number | null>(null);
  const [done, setDone] = useState<number[]>([]), [wrong, setWrong] = useState(false);
  const mistakes = useRef(0);
  const pick = (l: number | null, r: number | null) => {
    setLeft(l); setRight(r);
    if (l === null || r === null) return;
    if (l === r) {
      const all = [...done, l]; setDone(all); setLeft(null); setRight(null);
      if (all.length === e.options.length) onAnswer(mistakes.current === 0);
    } else { mistakes.current++; setWrong(true); setTimeout(() => { setWrong(false); setLeft(null); setRight(null); }, 600); }
  };
  const cls = (id: number, on: boolean) => `option small${done.includes(id) ? ' right' : on ? (wrong ? ' wrong' : ' picked') : ''}`;
  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div className="options grow">{e.options.map((o) => <button key={o.id} className={cls(o.id, left === o.id)} disabled={done.includes(o.id) || wrong} onClick={() => { void sayText(o.word); pick(o.id, right); }}>{o.word}</button>)}</div>
      <div className="options grow">{meanings.map((o) => <button key={o.id} className={cls(o.id, right === o.id)} disabled={done.includes(o.id) || wrong} onClick={() => pick(left, o.id)}>{o.meaning}</button>)}</div>
    </div>);
}
/** Reading a sentence aloud. All words must be heard; until then the learner can try again, hear the own voice or go on. */
function ReadSpeak({ e, onAnswer, answered, onHide }: { e: Exercise; onAnswer: Answer; answered: boolean | null; onHide: () => void }) {
  const words = e.sentence!.split(/\s+/).filter(Boolean);
  const [heard, setHeard] = useState<boolean[] | null>(null), [mine, setMine] = useState<Float32Array | null>(null), [asking, setAsking] = useState(false);
  const speaking = useSpeaking(async (pcm) => {
    const found = heardWords(await transcribe(pcm), e.sentence!);
    setHeard(found); setMine(pcm);
    onAnswer(found.every(Boolean), false);
  });
  const idle = speaking.state === 'idle';
  return (
    <>
      <div className="row middle"><SayButton text={e.sentence!} size={32} /><SayButton text={e.sentence!} slow size={28} label={t('video.hint.slow.down')} /></div>
      <p className="phrase center">{words.map((w, i) => <span key={i} className={heard && idle ? (heard[i] ? 'good' : 'bad') : ''}>{w} </span>)}</p>
      {e.meaning && <p className="muted center">{e.meaning}</p>}
      <div style={{ marginTop: 'auto', position: 'relative' }}>{answered !== true && <Mic speaking={speaking} options={{ maxMs: phraseTimeout(e.sentence!), endOfSpeechMs: END_OF_SPEECH_MS }} />}
        {mine && idle && answered === false && <OwnVoice pcm={mine} className="own-voice" />}
        {answered === null && idle && <button className="btn text block" onClick={() => setAsking(true)}>{t('words.practice.speak.mode.skip.button')}</button>}</div>
      {asking && <Sheet onClose={() => setAsking(false)}><p className="center">{t('words.practice.speak.mode.skip.modal')}</p><button className="btn block" onClick={onHide}>{t('words.practice.speak.mode.skip.modal.button')}</button></Sheet>}
    </>);
}

const TITLES: Record<Exercise['type'], (e: Exercise) => string> = {
  // most words have an English description instead of a translation
  TRANSLATE_SINGLE_CHOICE: () => t('web.which.word'), LISTEN_SINGLE_CHOICE: () => t('screen.unspeakable.modes.listen.single.choice.title'), FILL_IN_BLANKS: () => t('screen.unspeakable.modes.fill.in.blanks.title'),
  TRANSLATE_PAIRS: () => t('screen.unspeakable.modes.translate.pairs.title'), TRANSLATE_PUZZLE: () => t('screen.unspeakable.modes.translate.puzzle.title'), LISTEN_PUZZLE: () => t('screen.unspeakable.modes.listen.puzzle.title'), READ_SPEAK: () => t('words.practice.header.read.and.speak'),
};
function WordExercise({ e, onAnswer, answered, onHide }: { e: Exercise; onAnswer: Answer; answered: boolean | null; onHide: () => void }) {
  const listen = e.type.startsWith('LISTEN') ? (e.sentence ?? e.word!) : null;
  useEffect(() => { if (listen) void sayText(listen); }, [listen]);
  return (
    <>
      <p className="muted strong">{TITLES[e.type](e)}</p>
      {listen && <div className="row middle"><SayButton text={listen} size={56} /><SayButton text={listen} slow size={36} label={t('video.hint.slow.down')} /></div>}
      {e.type === 'TRANSLATE_SINGLE_CHOICE' && <><p className="phrase center">{e.meaning}</p><Choice options={e.options} label={(o) => o.word} isRight={(o) => o.id === e.wordId} onAnswer={onAnswer} /></>}
      {e.type === 'LISTEN_SINGLE_CHOICE' && <Choice options={e.options} label={(o) => o.word} isRight={(o) => o.id === e.wordId} onAnswer={onAnswer} />}
      {e.type === 'FILL_IN_BLANKS' && <><p className="phrase">{e.sentence!.replaceAll('***', '_____')}</p>{e.meaning && <p className="muted">{e.meaning}</p>}<Choice options={e.options} label={(o) => o.word} isRight={(o) => o.id === e.wordId} onAnswer={onAnswer} /></>}
      {e.type === 'TRANSLATE_PAIRS' && <Pairs e={e} onAnswer={onAnswer} />}
      {e.type.endsWith('PUZZLE') && <>{e.type === 'TRANSLATE_PUZZLE' && <p className="phrase">{e.meaning}</p>}<Puzzle e={e} onAnswer={onAnswer} answered={answered} /></>}
      {e.type === 'READ_SPEAK' && <ReadSpeak e={e} onAnswer={onAnswer} answered={answered} onHide={onHide} />}
    </>);
}

export function WordsPracticePage() {
  const [params] = useSearchParams();
  const journey = useJourneyItem('/words'), { leave } = journey;
  usePracticeTime(); useStopSound();
  const [counting, setCounting] = useState(true);
  const { data, error } = useLoad(async () => {
    const ids = params.get('words')?.split(',').map(Number);
    const p = journey.id ? await backend.words.getJourneyWordsPracticeData(journey.id, params.get('type') ?? 'WORDS')
      : await backend.words.startWordsPractice(ids ? { words: ids } : { kind: params.get('kind') as WordsKind, packId: Number(params.get('pack')) || null });
    const speaks = [...p.items, ...p.repeat].some((e) => e.type === 'READ_SPEAK') && !settings().speakingOff && await askMicrophone();
    const usable = (list: Exercise[]) => list.filter((e) => speaks || e.type !== 'READ_SPEAK');
    const items = usable(p.items), repeat = usable(p.repeat);
    if (speaks) void warmUp.speech().catch(console.error);
    return { all: [...items, ...repeat], repeatFrom: repeat.length && items.length ? items.length : undefined, before: p.before };
  }, []);
  const [result, setResult] = useState<{ correct: number; total: number; stats: PracticeStats } | null>(null);
  // nothing to review yet: the Journey must not stop here
  useEffect(() => { if (data?.all.length === 0 && journey.id) void journey.complete(); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (data && !data.all.length) return <Page fill back={leave} title={t('content.kind.review.words')}><p className="muted center" style={{ margin: 'auto' }}>{t('screen.unspeakable.list.inProgress.empty.title')}</p><div className="bottom"><button className="btn block" onClick={leave}>{t('common.continue')}</button></div></Page>;
  if (error || counting || !data) return <Page back title={t('screen.words.header')}>{(error || !counting) && <Loading error={error} />}{!error && counting && <Counter onDone={() => setCounting(false)} onClose={leave} />}</Page>;
  if (result) return <WordsReward {...result} before={data.before} onClose={leave} />;
  return (
    <Runner items={data.all} repeatFrom={data.repeatFrom} title={t('screen.words.header')} onClose={leave} report={{ where: 'WORDS_PRACTICE', what: (e) => [e.type, e.word, e.sentence].filter(Boolean).join(': ') }}
      render={(e, answer, answered, drop) => <WordExercise e={e} onAnswer={answer} answered={answered} onHide={() => drop((x) => x.type === 'READ_SPEAK')} />}
      solution={(e) => (e.type === 'TRANSLATE_PAIRS' || e.type === 'READ_SPEAK' ? null : e.sentence2 ?? e.word)}
      save={(e, ok) => backend.words.saveWordsPracticeResult({ wordId: e.wordId, trainTotal: 1, mistakeTotal: ok ? 0 : 1 })}
      onDone={(correct, total) => void (async () => {
        await journey.complete();
        wordsPracticed(journey.id !== null);
        setResult({ correct, total, stats: await backend.words.getPracticeStatistics([...new Set(data.all.map((e) => e.wordId))]) });
      })()} />);
}
/** WordsRewardActivity */
function WordsReward({ correct, total, stats, before, onClose }: { correct: number; total: number; stats: PracticeStats; before: { learned: number; inProgress: number }; onClose: () => void }) {
  const list = (title: string, color: string, more: number, words: WordRow[]) => words.length > 0 && (
    <div className="card" style={{ marginTop: 16 }}><div className="row between strong" style={{ color, borderBottom: '1px solid', paddingBottom: 12 }}><span>{title}</span>{more > 0 && <span>+{more}</span>}</div>
      {words.map((w) => <div className="row word-line" key={w.id}><span className="grow"><b>{w.word}</b><br /><span className="muted small">{w.meaning}</span></span><WordState w={w} /></div>)}</div>);
  return (
    <Page fill title={t('screen.unspeakable.modes.statistics.title')}>
      <div className="center" style={{ padding: '24px 0' }}><ScoreRing percent={total ? Math.round(correct / total * 100) : 100} label={t('screen.reward.practice.correct')} /></div>
      {list(t('screen.unspeakable.list.learned.header.title'), 'var(--green)', stats.learnedTotal - before.learned, stats.completed)}{list(t('screen.unspeakable.list.inProgress.header.title'), 'var(--yellow)', stats.inProgressTotal - before.inProgress, stats.inProgress)}
      <div className="bottom"><button className="btn block" onClick={onClose}>{t('common.continue')}</button></div>
    </Page>);
}

export function GrammarPracticePage() {
  const { programId, id } = useParams();
  const navigate = useNavigate();
  usePracticeTime(); useStopSound();
  const { data, error } = useLoad(async () => {
    await backend.grammar.postGrammarHistory(Number(programId), Number(id), 'TOPIC');
    return backend.grammar.getGrammarTopic(Number(id), Number(programId));
  }, [programId, id]);
  const [correct, setCorrect] = useState<number | null>(null);
  if (!data) return <Page back title={t('grammar.kind.exercises')}><Loading error={error} /></Page>;
  if (correct !== null) return <GrammarReward quality={Math.round(correct / data.items.length * 100)} next={data.next} programId={Number(programId)} onAgain={() => setCorrect(null)} />;
  if (!data.items.length) return <Page back title={data.name}><p className="muted">{t('web.empty')}</p></Page>;
  return (
    <Runner<GrammarExercise> items={data.items} title={data.name} right={data.theoryId && <TheoryLink programId={programId!} id={data.theoryId} />} onClose={() => navigate('/grammar')}
      render={(e, answer) => <><p className="muted strong">{t('screen.unspeakable.modes.fill.in.blanks.title')}</p><p className="phrase">{e.sentence.replaceAll('***', '_____')}</p><Blank e={e} onAnswer={answer} /></>}
      solution={(e) => e.sentence.replaceAll('***', e.correct)} save={(e, ok) => backend.grammar.postGrammarTopicProgress(e.id, 1, ok ? 0 : 1)} onDone={setCorrect} report={{ where: 'GRAMMAR_PRACTICE', what: (e) => e.sentence }} />);
}
function Blank({ e, onAnswer }: { e: GrammarExercise; onAnswer: Answer }) {
  const options = useMemo(() => shuffle(e.options).map((word, id) => ({ id, word, meaning: null })), [e]);
  return <Choice options={options} label={(o) => o.word} isRight={(o) => o.word === e.correct} onAnswer={onAnswer} />;
}
/** Port of GrammarRewardActivity. */
export function GrammarReward({ quality, next, programId, onAgain }: { quality: number; next: GrammarNext | null; programId: number; onAgain: () => void }) {
  const navigate = useNavigate();
  const [over, setOver] = useState(false), pick = useRef(Math.floor(Math.random() * 3));
  const close = () => navigate('/grammar', { replace: true });
  return (
    <Page fill back={close} title="" right={<button className="btn second low" onClick={onAgain}><Icon name="ic_try_again" size={20} />{t('common.try.again')}</button>}>
      <div className="center col" style={{ margin: 'auto', alignItems: 'center', gap: 28 }}><h1 className={over ? 'appear' : ''} style={{ visibility: over ? undefined : 'hidden' }}>{t(`episode.info.practice.${quality >= 80 ? 'success' : 'failure'}.${pick.current}` as TextKey)}</h1>
        <ScoreRing percent={quality} onEnd={() => { setOver(true); effect('success.mp3'); }} /></div>
      <div className="bottom"><button className="btn block" onClick={() => (next ? navigate(grammarPath(next.programId ?? programId, next), { replace: true }) : close())}>{t('common.continue')}</button>
        {next && <button className="btn text block" onClick={close}>{t('screen.practice.modal.exit.button.close')}</button>}</div></Page>);
}
