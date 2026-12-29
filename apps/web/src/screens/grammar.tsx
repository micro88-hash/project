/** The Grammar tab: programs by level, theory and speaking tasks. Ports of the modules grammar, grammartheory and grammarspeaking. */
import type { GrammarKind, GrammarLevel, GrammarProgramItem, GrammarResult, GrammarSpeakingTask } from '@lolaspeak/data';
import { heardWords, speechText, transcribe, warmUp } from '@lolaspeak/speech';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { t } from '../i18n.ts';
import { GrammarSheet } from '../mistakes.tsx';
import { ReportButton } from '../report.tsx';
import { phraseTimeout, settings, updateSettings } from '../settings.ts';
import { flame, Mic, OwnVoice, useSpeaking } from '../speaking.tsx';
import { Tour } from '../tour.tsx';
import { Dashes, Icon, Loading, Page, ProfileLink, Ring, SayButton, Segments, useBack, useBottom, useLoad, usePracticeTime, useStopSound } from '../ui.tsx';
import { AddWordsButton } from './collections.tsx';
import { GrammarReward } from './words-practice.tsx';

export const grammarPath = (programId: number, x: { type: GrammarKind; exerciseId: number }) => `/grammar/${x.type.toLowerCase()}/${programId}/${x.exerciseId}`;
const KIND: Record<GrammarKind, { cover: string; color: string; label: () => string }> = {
  THEORY: { cover: '/img/grammar_task_theory_cover.webp', color: '#dc6cef', label: () => t('grammar.kind.theory') },
  TOPIC: { cover: '/img/grammar_task_exercises_cover.webp', color: '#07c9a6', label: () => t('grammar.kind.exercises') },
  SPEAKING: { cover: '/img/grammar_task_speaking_cover.webp', color: '#4d68f3', label: () => t('grammar.kind.speaking') },
};
/** To the theory of an exercise, to look something up. */
export const TheoryLink = ({ programId, id }: { programId: string | number; id: number }) => <Link className="chip theory-link" to={`/grammar/theory/${programId}/${id}?look=1`}><img src={KIND.THEORY.cover} alt="" />{t('grammar.kind.theory')}</Link>;

// ------------------------------------------------------------------ the tab
/** Opens where the learner was, else at the first program that is not finished. */
const place = (l: GrammarLevel) => l.lastProgram ?? l.programs.find((p) => p.completed < p.steps.length)?.id ?? null;

export function GrammarPage() {
  const { data, error } = useLoad(() => backend.grammar.getGrammarProgramAll(), []);
  const [level, setLevel] = useState<number | null>(settings().grammarLevel || null);
  const [open, setOpen] = useState<number | null>(null), [query, setQuery] = useState<string | null>(null);
  const jump = useRef<ScrollLogicalPosition | null>(null);
  const shown = data && (data.levels.find((l) => l.id === (level ?? data.lastLevel)) ?? data.levels[0]);
  const show = (l: GrammarLevel, program = place(l)) => { setLevel(l.id); updateSettings({ grammarLevel: l.id }); setOpen(program); setQuery(null); jump.current = 'center'; };
  useEffect(() => { if (shown) { setOpen(place(shown)); jump.current = 'center'; } }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (jump.current) document.querySelector('.topic.open')?.scrollIntoView({ block: jump.current === 'center' && document.querySelector('.topic') === document.querySelector('.topic.open') ? 'nearest' : jump.current }); jump.current = null; }, [open, level, query]);
  if (!shown) return <Page title={t('screen.grammar.header')}><Loading error={error} /></Page>;
  const find = (query ?? '').trim().toLowerCase(), found = find ? data!.levels.map((l) => ({ l, programs: l.programs.filter((p) => p.name.toLowerCase().includes(find)) })).filter((x) => x.programs.length) : [];
  if (query !== null) return (
    <Page title={<input className="input" type="search" autoFocus aria-label={t('screen.grammar.header')} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery(null); }} />} right={<button className="btn text low" onClick={() => setQuery(null)}>{t('common.cancel')}</button>}>
      {find && !found.length && <p className="muted center" style={{ padding: 40 }}>{t('words.collections.adding.word.no.result')}</p>}
      {found.map(({ l, programs }) => <section key={l.id}><div className="title"><h2>{l.name}</h2></div><div className="list">{programs.map((p) => <button key={p.id} className="item" onClick={() => show(l, p.id)}><span className="grow strong">{p.name}</span><Steps p={p} /></button>)}</div></section>)}
    </Page>);
  return (
    <Page title={t('screen.grammar.header')} right={<><button className="icon-btn" aria-label={t('web.search')} title={t('web.search')} onClick={() => setQuery('')}><Icon name="ic_search" size={48} /></button><ProfileLink /></>}>
      <div className="levels">{data!.levels.map((l) => <button key={l.id} className={l === shown ? 'on' : ''} aria-pressed={l === shown} onClick={() => show(l)}><Ring value={l.total ? l.completed / l.total : 0} size={64} label={l.name} /></button>)}</div>
      <div className="list">{shown.programs.map((p) => <Program key={p.id} p={p} open={open === p.id} onToggle={() => { jump.current = 'nearest'; setOpen(open === p.id ? null : p.id); }} />)}</div>
      <Tour id="grammar" hints={[{ at: '.levels .on', text: t('screen.grammar.difficulty.tooltip') }]} />
    </Page>);
}
const Steps = ({ p }: { p: GrammarProgramItem }) => <Dashes total={p.steps.length} done={p.completed}><Icon name="check" size={22} color={p.steps.length > 0 && p.completed >= p.steps.length ? 'var(--yellow)' : '#ffffff4d'} /></Dashes>;
function Program({ p, open, onToggle }: { p: GrammarProgramItem; open: boolean; onToggle: () => void }) {
  const now = p.steps.find((s) => !s.completed);
  return (
    <div className={`card topic${open ? ' open' : ''}`}>
      <button aria-expanded={open} onClick={onToggle}><span className="grow strong">{p.name}</span><Steps p={p} /></button>
      {open && <div className="tasks">{p.steps.map((s) => (
        <Link key={`${s.type}${s.exerciseId}`} className="exercise-card" style={{ '--c': KIND[s.type].color } as CSSProperties} to={grammarPath(p.id, s)}><img src={KIND[s.type].cover} alt="" />{KIND[s.type].label()}
          {s.completed && <Icon name="ic_tick_yellow_circle_24" />}{s === now && <span className="btn">{t('personalizing.button.start')}</span>}</Link>))}</div>}
    </div>);
}

// ------------------------------------------------------------------ theory
export function TheoryPage() {
  const { programId, id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const look = params.has('look'); // opened from an exercise, to look something up
  const { data, error } = useLoad(async () => {
    const theory = await backend.grammar.getGrammarTheory(Number(id), Number(programId));
    if (!look) { await backend.grammar.postGrammarHistory(Number(programId), Number(id), 'THEORY'); await backend.grammar.postGrammarTheoryProgress(Number(id)); }
    return theory;
  }, [programId, id]);
  const [height, setHeight] = useState(600);
  const frame = useRef<HTMLIFrameElement>(null);
  const back = useBack('/grammar'), leave = () => (look ? back() : navigate('/grammar', { replace: true }));
  return (
    <Page fill back={leave} title={data?.name ?? t('grammar.kind.theory')} right={<ReportButton where="GRAMMAR_THEORY" what={() => data?.name ?? ''} />}>
      {!data ? <Loading error={error} /> : <>
        {/* the page is a document of its own; without scripts it cannot do anything but be read */}
        <iframe ref={frame} className="theory" sandbox="allow-same-origin" title={data.name} style={{ height }} srcDoc={data.html}
          onLoad={() => { const d = frame.current?.contentDocument; if (!d) return; const fit = () => setHeight(Math.max(200, d.documentElement.scrollHeight)); setHeight(200); requestAnimationFrame(fit); new ResizeObserver(fit).observe(d.body); }} />
        <div className="bottom">{look ? <button className="btn block" onClick={leave}>{t('common.back')}</button>
          : <button className="btn block" onClick={() => (data.next ? navigate(grammarPath(data.next.programId, data.next), { replace: true }) : leave())}>{t('screen.practice.guide.control.next')}</button>}</div></>}
    </Page>);
}

// ------------------------------------------------------------------ speaking
interface Said { text: string; right: boolean }
/** Says the finished sentence, task by task. The answers before stay on the page like a chat. */
export function GrammarSpeakingPage() {
  const { programId, id } = useParams();
  const navigate = useNavigate();
  usePracticeTime(); useStopSound();
  const { data, error } = useLoad(async () => {
    await backend.grammar.postGrammarHistory(Number(programId), Number(id), 'SPEAKING');
    return backend.grammar.getGrammarSpeaking(Number(id), Number(programId));
  }, [programId, id]);
  const [said, setSaid] = useState<Said[]>([]), [answer, setAnswer] = useState<(Said & { pcm: Float32Array }) | null>(null);
  const [waiting, setWaiting] = useState(false), [hint, setHint] = useState(false), [diff, setDiff] = useState<GrammarResult | null>(null), [finished, setFinished] = useState(false);
  useEffect(() => { void warmUp.speech().catch(console.error); }, []);
  useEffect(() => { // goes on where it was left
    if (!data) return;
    const open = data.tasks.findIndex((x) => x.said === null), before = (open < 0 ? data.tasks : data.tasks.slice(0, open)).map((x) => ({ text: x.said!, right: x.right }));
    setSaid(before); setWaiting(before.length > 0);
  }, [data]);
  useBottom([said.length, answer, waiting]);
  const task: GrammarSpeakingTask | undefined = data?.tasks[said.length];
  const speaking = useSpeaking(async (pcm) => {
    const text = await transcribe(pcm), right = heardWords(text, task!.answer).every(Boolean);
    setAnswer({ pcm, text, right });
    if (right) flame();
  });
  if (!data) return <Page back title={t('grammar.kind.speaking')}><Loading error={error} /></Page>;
  if (!data.tasks.length) return <Page back title={data.name}><p className="muted">{t('web.empty')}</p></Page>;
  const again = () => { setSaid([]); setAnswer(null); setHint(false); setWaiting(false); setFinished(false); };
  if (finished) return <GrammarReward programId={Number(programId)} next={data.next} quality={Math.round(said.filter((x) => x.right).length / data.tasks.length * 100)} onAgain={again} />;
  const send = async () => {
    const { text, right } = answer!;
    await backend.grammar.postGrammarSpeakingProgress(task!.id, text, right ? 100 : 0);
    setSaid([...said, { text, right }]); setAnswer(null); setHint(false);
  };
  const explain = async () => setDiff(JSON.parse((await speechText()).compareCorrection(answer!.text || '-', task!.answer, null, null, false, null)) as GrammarResult);
  const idle = speaking.state === 'idle';
  return (
    <Page fill back={() => navigate('/grammar', { replace: true })} title={data.name} right={<>{data.theoryId && <TheoryLink programId={programId!} id={data.theoryId} />}<ReportButton where="GRAMMAR_SPEAKING" what={() => task?.answer ?? data.name} /></>}>
      <Segments total={data.tasks.length} done={said.length} />
      <div className="chat" style={{ marginTop: 'auto' }}>{said.map((x, i) => <Task key={data.tasks[i]!.id} task={data.tasks[i]!} said={x} />)}</div>
      <div className="bottom">
        {task && !waiting && <>
          <div className="card col center" style={{ alignItems: 'center' }}><p className="muted small">{task.instruction}</p><p className="phrase" style={{ fontSize: 22 }}>{task.show}</p>
            {hint && !answer && <div className="row hint-line"><p className="grow">{task.answer}</p><SayButton text={task.answer} /></div>}
            {answer && <div className={`bubble said ${answer.right ? 'right' : 'wrong'}`}>{answer.text || '…'}</div>}
            {answer && !answer.right && <button className="btn second low" onClick={() => void explain()}><Icon name="ic_ai_stars_white_24" size={20} />{t('grammar.speaking.explain')}</button>}</div>
          {answer && idle ? <div className="row"><OwnVoice pcm={answer.pcm} /><button className="btn second grow" onClick={() => setAnswer(null)}>{t('common.try.again')}</button><button className="btn grow" autoFocus onClick={() => void send()}>{t('common.send')}</button></div>
            : <div style={{ position: 'relative' }}>{idle && <button className="icon-btn hint-button" aria-pressed={hint} aria-label={t('chats.conversation.guided.speaking.meaning.hint')} title={t('chats.conversation.guided.speaking.meaning.hint')} onClick={() => setHint(!hint)}><Icon name="bulb" size={28} /></button>}
              <Mic speaking={speaking} options={() => { setAnswer(null); setHint(false); return { maxMs: phraseTimeout(task.answer) + 2000, endOfSpeechMs: 2000 }; }} /></div>}</>}
        {task && waiting && <><button className="btn block" onClick={() => setWaiting(false)}>{t('common.continue')}</button><button className="btn second block" onClick={again}>{t('common.try.again')}</button></>}
        {!task && <><button className="btn block" onClick={() => (waiting ? again() : setFinished(true))}>{t(waiting ? 'common.try.again' : 'screen.practice.modal.exit.button.close')}</button></>}
      </div>
      {diff && answer && <GrammarSheet said={answer.text || '…'} grammar={diff} voice="MALE" theory={data.theoryId ? <TheoryLink programId={programId!} id={data.theoryId} /> : undefined} onClose={() => setDiff(null)} />}
    </Page>);
}
function Task({ task, said }: { task: GrammarSpeakingTask; said: Said }) {
  return <><div className="bubble"><p className="muted small">{task.instruction}</p><p className="strong">{task.show}</p></div>
    <div className="row" style={{ justifyContent: 'flex-end', gap: 4 }}><AddWordsButton text={task.answer} /><div className={`bubble me said ${said.right ? 'right' : 'wrong'}`}>{said.text || '…'}</div></div></>;
}
