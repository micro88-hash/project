/** "Test your English" (LanguageTestActivity: vocabulary, grammar, word speed) and the level check (LevelCheckActivity). */
import type { LanguageTestResultRow, LevelCheckResultRow } from '@lolaspeak/data';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { backend } from '../backend.ts';
import { language, t, type TextKey } from '../i18n.ts';
import { appLevel, betterThan, cefrOf, grammarLevel, vocabularySize, type Cefr } from '../levels.ts';
import { Bar, Icon, Loading, Lottie, Page, Pic, Ring, toast, useBack, useFill, useLoad } from '../ui.tsx';

const shuffled = (n: number) => Array.from({ length: n }, (_, i) => [Math.random(), i] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const Close = ({ onClick }: { onClick: () => void }) => <button className="icon-btn" aria-label={t('screen.practice.modal.exit.button.close')} onClick={onClick}><Icon name="ic_close" /></button>;
/** What the learner picks in a test: chosen ones get a check. Right or wrong is not shown. */
const Glass = ({ on, big, className = '', onClick, children }: { on: boolean; big?: boolean; className?: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" className={`glass ${className}${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>{children}{on ? <Icon name="test_check_lime" size={big ? 28 : 26} /> : big && <i className="empty" />}</button>);

// ------------------------------------------------------------------ language test
interface VocabWord { id: number; title: string }
interface GrammarQuestion { id: number; type: string; question: string; translations?: Record<string, string>; options: { id: string; text: string; emoji: string | null }[]; correct_answer: string }
interface LexOption { id: number; word: string | null; image: string | null; is_correct: boolean | null; correct_position: number | null }
interface LexQuestion { id: number; type: string; title: string; localized_title?: Record<string, string>; image: string | null; images: string[] | null; word: string | null; options: LexOption[] | null; is_positive: boolean | null }

/** The time between an answer and the next question. */
const NEXT = 300;
const PAGES = [['beginner', 'words.test.select.screen.subtitle.beginner'], ['intermediate', 'words.test.select.screen.subtitle.intermediate'], ['advanced', 'words.test.select.screen.subtitle.advanced']] as const;

type Step = 'words' | 'wordsResult' | 'grammarStart' | 'grammar' | 'grammarResult' | 'lexStart' | 'lex' | 'lexResult';
type Answers = Record<number, boolean>;
const right = (answers: Answers) => Object.values(answers).filter(Boolean).length;
/** `wordsOnly`: the first start asks only for the words. */
export function LanguageTest({ onDone, wordsOnly }: { onDone: () => void; wordsOnly?: boolean }) {
  const { data, error } = useLoad(async () => {
    const [v, g, l] = await Promise.all(['vocab_test', 'grammar_test', 'lex_test'].map((n) => backend.misc.getAssetJson(`language_test/${n}.json`)));
    return { words: v as Record<'beginner' | 'intermediate' | 'advanced', VocabWord[]>, grammar: (g as { grammar_test: GrammarQuestion[] }).grammar_test, lex: (l as { data: LexQuestion[] }).data };
  }, []);
  const [step, setStep] = useState<Step>('words'), [index, setIndex] = useState(0);
  const [known, setKnown] = useState<Set<number>>(new Set()), answers = useRef<Answers>({});
  const row = useRef<LanguageTestResultRow | null>(null), saving = useRef(Promise.resolve()), started = useRef(Date.now()), since = useRef(0);
  useEffect(() => { scrollTo(0, 0); }, [step, index]);
  /** One row for every run, renewed with each part. */
  const save = (change: Partial<LanguageTestResultRow>) => {
    const before = row.current ?? { id: 0, startedAt: started.current, vocabKnownWords: 0, vocabTotalWords: 0, vocabEstimate: null, vocabNextMilestone: null, vocabAnswers: null, grammarStatus: 'not_taken', grammarCorrect: null, grammarTotal: null, grammarLevel: null, grammarNextLevel: null, grammarAnswers: null, lexStatus: 'not_taken', lexCorrect: null, lexTotal: null, lexQuality: null, lexSeconds: null, lexBetterThan: null, lexAnswers: null, updatedAt: 0 };
    row.current = { ...before, ...change, updatedAt: Date.now() };
    saving.current = saving.current.then(async () => { const now = row.current!, id = await backend.misc.saveLanguageTest(now); row.current = { ...row.current!, id: now.id || id }; }).catch(console.error);
  };
  if (!data) return <Page blue right={<Close onClick={onDone} />}><Loading error={error} /></Page>;
  const go = (s: Step) => { setStep(s); setIndex(0); answers.current = {}; if (s === 'lex') since.current = Date.now(); };
  const afterWords = () => (wordsOnly ? onDone() : go('grammarStart'));
  const skipGrammar = () => { save({ grammarStatus: 'skipped', grammarAnswers: JSON.stringify(answers.current) }); go('lexStart'); };
  const skipLex = () => { save({ lexStatus: 'skipped', lexAnswers: JSON.stringify(answers.current) }); void saving.current.then(onDone); };
  const next = (press: () => void, text: TextKey = 'screen.practice.guide.control.next', skip?: () => void) => <div className="bottom"><button className="btn block" onClick={press}>{t(text)}</button>{skip && <button className="btn text block" onClick={skip}>{t('common.skip')}</button>}</div>;

  if (step === 'words') {
    const [key, title] = PAGES[index]!;
    const count = (k: typeof PAGES[number][0]) => data.words[k].filter((w) => known.has(w.id)).length;
    const forward = () => {
      if (index < 2) { setIndex(index + 1); return; }
      const size = vocabularySize([count('advanced'), count('intermediate'), count('beginner')]), all = PAGES.flatMap(([k]) => data.words[k]);
      save({ vocabKnownWords: known.size, vocabTotalWords: all.length, vocabEstimate: size?.[0] ?? null, vocabNextMilestone: size?.[1] ?? null, vocabAnswers: JSON.stringify(all.map((w) => ({ word: w.id, know: known.has(w.id) }))) });
      if (size) go('wordsResult'); else afterWords();
    };
    return (
      <Page fill blue right={<Close onClick={afterWords} />}><div className="test"><h1>{t('words.test.select.screen.title')}</h1><p className="strong">{t(title)}</p>
        <div className="words" key={key}>{data.words[key].map((w) => <Glass key={w.id} big className="word" on={known.has(w.id)} onClick={() => setKnown((x) => { const n = new Set(x); if (!n.delete(w.id)) n.add(w.id); return n; })}>{w.title}</Glass>)}</div></div>{next(forward)}</Page>);
  }
  if (step === 'wordsResult') {
    const { vocabEstimate, vocabNextMilestone } = row.current!, words = (n: number) => t('common.plural.words', n).replace(String(n), '').trim();
    return <Page fill blue right={<Close onClick={afterWords} />}><Milestone title={t('words.test.result.header')} label={t('words.test.result.estimated.count')} now={<Count to={vocabEstimate!} after={900} />} next={<Count to={vocabNextMilestone!} after={2400} />} unit={[words(vocabEstimate!), words(vocabNextMilestone!)]} />{next(afterWords)}</Page>;
  }
  if (step === 'grammarStart') return <Page fill blue right={<Close onClick={skipGrammar} />}><Invitation title={t('onboarding.grammar.test.entrance.title')} text={t('onboarding.grammar.test.entrance.subtitle')} image="grammar_test" />{next(() => go('grammar'), 'personalizing.button.start', skipGrammar)}</Page>;
  if (step === 'grammarResult') return <Page fill blue right={<Close onClick={() => go('lexStart')} />}><Milestone title={t('onboarding.vocabulary.test.grammar.result.header.title')} label={t('onboarding.vocabulary.test.grammar.result.now.title')} now={row.current!.grammarLevel} next={row.current!.grammarNextLevel} />{next(() => go('lexStart'))}</Page>;
  if (step === 'lexStart') return <Page fill blue right={<Close onClick={skipLex} />}><Invitation title={t('onboarding.lexical.test.entrance.title')} text={t('onboarding.lexical.test.entrance.subtitle')} image="lexical_test" />{next(() => go('lex'), 'personalizing.button.start', skipLex)}</Page>;
  if (step === 'lexResult') return <Page fill blue right={<Close onClick={onDone} />}><LexResult quality={row.current!.lexQuality!} better={row.current!.lexBetterThan} seconds={row.current!.lexSeconds!} />{next(onDone)}</Page>;

  const questions = step === 'grammar' ? data.grammar : data.lex, q = questions[index]!;
  const forward = () => {
    if (index + 1 < questions.length) { setIndex(index + 1); return; }
    const all = answers.current, n = right(all);
    if (step === 'grammar') {
      const [now, then] = grammarLevel(n);
      save({ grammarStatus: 'completed', grammarCorrect: n, grammarTotal: questions.length, grammarLevel: now, grammarNextLevel: then, grammarAnswers: JSON.stringify(all) });
      go('grammarResult'); return;
    }
    const seconds = Math.trunc((Date.now() - since.current) / 1000), given = Object.keys(all).length, accuracy = given ? n / given : 0;
    save({ lexStatus: 'completed', lexCorrect: n, lexTotal: questions.length, lexQuality: Math.trunc(accuracy * 100), lexSeconds: seconds, lexBetterThan: given ? betterThan(seconds / (accuracy + 0.01)) : null, lexAnswers: JSON.stringify(all) });
    go('lexResult');
  };
  const answer = (ok: boolean) => { answers.current[q.id] = ok; setTimeout(forward, NEXT); };
  return (
    <Page fill blue title={step === 'lex' && <Clock since={since.current} />} right={<Close onClick={step === 'grammar' ? skipGrammar : skipLex} />}><Bar value={index / questions.length} />
      <div className="test slide" key={`${step}${q.id}`}>{step === 'grammar' ? <Grammar q={q as GrammarQuestion} onAnswer={answer} /> : <Lexical q={q as LexQuestion} onAnswer={answer} />}</div>
      <div className="bottom"><button className="btn text block" onClick={forward}>{t('common.skip')}</button></div></Page>);
}
function Clock({ since }: { since: number }) {
  const [, tick] = useState(0), s = Math.floor((Date.now() - since) / 1000);
  useEffect(() => { const timer = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(timer); }, []);
  return <time>{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</time>;
}
export function Invitation({ title, text, image }: { title: string; text: string; image: string }) {
  const [about, time] = t('onboarding.test.takes.one.minute').split('\n');
  return <div className="invitation"><h1>{title}</h1><img src={`/img/${image}.webp`} alt="" width={280} height={280} /><p>{text}</p><div className="col"><Icon name="ic_clock_32" size={32} /><b>{about}<br /><span>{time}</span></b></div></div>;
}
/** A sentence with a gap, or a question about four pictures. */
function Grammar({ q, onAnswer }: { q: GrammarQuestion; onAnswer: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null), pictures = q.type === 'multiple_choice';
  const pick = (id: string) => { if (picked !== null) return; setPicked(id); onAnswer(id === q.correct_answer); };
  const [before, after = ''] = q.question.split(/_{3,}/);
  return <>
    {pictures ? <p className="question">{q.translations?.[language()] || q.question}</p>
      : <p className="question">{before}<span className="gap">{q.options.map((o) => <span key={o.id} className={picked === o.id ? 'in' : ''} aria-hidden={picked !== o.id}>{o.text}</span>)}</span>{after}</p>}
    <div className={pictures ? 'four' : 'pills'}>{q.options.map((o) => <Glass key={o.id} on={picked === o.id} className={pictures ? 'picture' : ''} onClick={() => pick(o.id)}>{pictures ? <Pic src={o.emoji} icon="" /> : o.text}</Glass>)}</div></>;
}
function Lexical({ q, onAnswer }: { q: LexQuestion; onAnswer: (ok: boolean) => void }) {
  const [chosen, setChosen] = useState<LexOption[]>([]), [mood, setMood] = useState<boolean | null>(null), title = <p className="t-task">{q.localized_title?.[language()] || q.title}</p>;
  if (q.type === 'lex_pos_neg') {
    const pick = (positive: boolean) => { if (mood !== null) return; setMood(positive); onAnswer(positive === q.is_positive); };
    return <>{title}<p className="t-word">{q.word}</p><div className="moods">{([[false, 'thumb_down_100', 'onboarding.lexical.test.meaning.negative'], [true, 'thumb_up_100', 'onboarding.lexical.test.meaning.positive']] as const).map(([positive, image, text]) => <button key={text} type="button" className={`${positive ? 'm-yes' : 'm-no'}${mood === positive ? ' on' : ''}`} aria-pressed={mood === positive} onClick={() => pick(positive)}><img src={`/img/${image}.webp`} alt="" width={100} height={100} /><b>{t(text)}</b></button>)}</div></>;
  }
  if (q.type === 'lex_combine_images_by_word') { // the pictures of the two parts of a word, in their order
    const pick = (o: LexOption) => { if (chosen.length === 2 || chosen.includes(o)) return; const all = [...chosen, o]; setChosen(all); if (all.length === 2) onAnswer(all.every((x, i) => x.correct_position === i)); };
    const place = (n: number) => { const o = chosen[n]; return o ? <button type="button" className="place" aria-label={t('common.remove')} disabled={chosen.length === 2} onClick={() => setChosen([])}><Pic src={o.image} icon="" /><Icon name="ic_close" size={12} /></button> : <span className="place"><Icon name="ic_question_64" size={64} /></span>; };
    return <>{title}<p className="t-word">{q.word}</p><div className="sum">{place(0)}<Icon name="ic_plus_32" size={32} />{place(1)}</div><div className="four">{q.options!.map((o) => <Glass key={o.id} className="picture" on={chosen.includes(o)} onClick={() => pick(o)}><Pic src={o.image} icon="" /></Glass>)}</div></>;
  }
  const pick = (o: LexOption) => { if (chosen.length) return; setChosen([o]); onAnswer(o.is_correct === true); }, two = q.type === 'lex_combine_words_by_images', small = q.type === 'lex_word_by_image_text';
  return <>{title}<div className="sum">{two ? <><Pic src={q.images?.[0]} icon="" style={{ width: 96, height: 96 }} /><Icon name="ic_plus_32" size={32} /><Pic src={q.images?.[1]} icon="" style={{ width: 96, height: 96 }} /></> : <Pic src={q.image} icon="" style={{ width: small ? 80 : 104, height: small ? 80 : 104 }} />}</div>{small && <p className="t-word">{q.word}</p>}
    <div className={`pills${two || small ? '' : ' bold'}`}>{q.options!.map((o) => <Glass key={o.id} on={chosen.includes(o)} onClick={() => pick(o)}>{o.word}</Glass>)}</div></>;
}
/** A number that runs up from 0 in a second. */
function Count({ to, after }: { to: number; after: number }) {
  const [n, setN] = useState(0);
  useEffect(() => { const from = performance.now() + after, timer = setInterval(() => { const part = Math.min(1, Math.max(0, (performance.now() - from) / 1000)); setN(Math.round(to * part)); if (part === 1) clearInterval(timer); }, 40); return () => clearInterval(timer); }, [to, after]);
  return <>{n}</>;
}
/** The way from today to the next milestone, which is a month away. */
function Milestone({ title, label, now, next, unit = ['', ''] }: { title: string; label: string; now: ReactNode; next: ReactNode; unit?: [string, string] }) {
  const [on, setOn] = useState(false), date = useMemo(() => { const d = new Date(); d.setMonth(d.getMonth() + 1); return d; }, []);
  useEffect(() => { const timer = setTimeout(() => setOn(true), 300); return () => clearTimeout(timer); }, []);
  const month = date.toLocaleDateString(language(), { month: 'long' });
  return (
    <div className="milestone">{on && <Lottie name="vocabulary_test_results.json" loop={false} />}<h1>{title}</h1>
      <div className="m-now"><p style={{ animationDelay: '1.1s' }}>{label}</p><b style={{ animationDelay: '.9s' }}>{now}</b><span style={{ animationDelay: '1.1s' }}>{unit[0]}</span></div>
      <div className="m-then"><p style={{ animationDelay: '2.5s' }}>{t('words.test.result.future.count')}</p><b style={{ animationDelay: '2.4s' }}>{next}</b><span style={{ animationDelay: '2.5s' }}>{unit[1]}</span></div>
      <div className="m-now foot"><span style={{ animationDelay: '.8s' }}>{t('paywall.guide.option_1.title')}</span></div>
      <div className="m-then foot"><b style={{ animationDelay: '2.5s' }}>{date.getDate()}</b><span style={{ animationDelay: '2.5s' }}>{month.charAt(0).toUpperCase() + month.slice(1)}</span></div></div>);
}
function LexResult({ quality, better, seconds }: { quality: number; better: number | null; seconds: number }) {
  const shown = Math.round(quality * useFill(true, undefined, undefined, 2100)), [start, end] = t('onboarding.lexical.test.result.subtitle', '\n').split('\n');
  return (
    <div className="invitation"><h1>{t('onboarding.lexical.test.result.title')}</h1>{better !== null && <h2>{start}<span>{better}%</span>{end}</h2>}
      <svg width={0} height={0} aria-hidden style={{ position: 'absolute' }}><linearGradient id="lex-ring" x1="1" y1="1" x2="0" y2="0"><stop stopColor="#ea6aff" /><stop offset=".5" stopColor="#37ddf7" /><stop offset="1" stopColor="#9aff97" /></linearGradient></svg>
      <Ring live value={shown / 100} size={180} color="url(#lex-ring)" label={<>{shown}%<small>{t('screen.reward.practice.correct')}</small></>} />
      <div className="col"><Icon name="ic_stopwatch_32" size={32} /><b className="number">{seconds}</b><b>{t('common.plural.seconds.without.digits', seconds)}</b></div></div>);
}
export function LanguageTestPage() {
  return <LanguageTest onDone={useBack('/settings')} />;
}

// ------------------------------------------------------------------ level check
interface Question { id: number; type: string; cefr: string; prompt: string; options: string[]; answer: number }
const RESULT: Record<Cefr, TextKey> = { A1: 'level.check.result.a1', A2: 'level.check.result.a2', B1: 'level.check.result.b1', B2: 'level.check.result.b2', C1: 'level.check.result.c1' };

export function LevelCheck({ declared, onDone }: { declared: string | null; onDone: () => void }) {
  const { data, error } = useLoad(async () => backend.misc.getAssetJson('level_check/questions.json') as Promise<{ types: Record<string, string>; questions: Question[] }>, []);
  const [step, setStep] = useState<'start' | 'questions' | 'result'>('start'), [index, setIndex] = useState(0), [picked, setPicked] = useState<number | null>(null), [flagged, setFlagged] = useState(false), [cefr, setCefr] = useState<Cefr>('A1');
  const answers = useRef<{ question: number; answer?: string; correct: boolean; flagged: boolean }[]>([]), id = useRef(0), startedAt = useRef(Date.now()), saving = useRef(Promise.resolve());
  useEffect(() => { scrollTo(0, 0); }, [step, index]);
  const order = useMemo(() => data?.questions.map((q) => shuffled(q.options.length)), [data]);
  const save = (status: 'started' | 'completed' | 'skipped', level: Cefr | null = null) => {
    const row: LevelCheckResultRow = { id: 0, startedAt: startedAt.current, finishedAt: status === 'started' ? null : Date.now(), status, declaredLevel: declared, correct: answers.current.filter((a) => a.correct).length, total: data!.questions.length, cefrLevel: level, appLevel: level && appLevel(level), answers: JSON.stringify(answers.current) };
    saving.current = saving.current.then(async () => { const saved = await backend.misc.saveLevelCheck({ ...row, id: id.current }); id.current ||= saved; }).catch(console.error);
  };
  if (!data) return <Page blue right={<Close onClick={onDone} />}><Loading error={error} /></Page>;
  if (step === 'start') return (
    <Page fill blue right={<Close onClick={onDone} />}><div className="invitation"><h1>{t('level.check.welcome')}</h1><p>{t('level.check.confirm')}</p><Icon name="level_check_avatar" size={280} /><div className="col"><Icon name="ic_stopwatch_32" size={24} color="#7fd3c6" /><b>{t('level.check.duration')}</b></div></div>
      <div className="bottom"><button className="btn block" onClick={() => { startedAt.current = Date.now(); save('started'); setStep('questions'); }}>{t('screen.practice.guide.control.next')}</button></div></Page>);
  if (step === 'result') return (
    <Page fill blue right={<Close onClick={onDone} />}><div className="invitation"><h1>{t('level.check.result.title')}</h1><div className="level-card"><Icon name="level_check_badge" size={28} /><h2>{t(RESULT[cefr])}</h2><Growth /></div></div>
      <div className="bottom"><button className="btn block" onClick={onDone}>{t('level.check.start.path')}</button></div></Page>);
  const q = data.questions[index]!;
  const choose = (option: number | null) => { // null = "I don't know"
    if (picked !== null) return;
    setPicked(option ?? -1);
    answers.current.push({ question: q.id, ...(option !== null && { answer: q.options[option]! }), correct: option === q.answer, flagged });
    const last = index + 1 === data.questions.length, level = last ? cefrOf(data.questions, new Set(answers.current.filter((a) => a.correct).map((a) => a.question))) : 'A1';
    save(last ? 'completed' : 'started', last ? level : null);
    if (last) { setCefr(level); void backend.state.saveUsersLevel(appLevel(level)); }
    setTimeout(() => { setPicked(null); setFlagged(false); if (last) setStep('result'); else setIndex(index + 1); }, 1000);
  };
  return (
    <Page fill blue right={<><button className="icon-btn" aria-label={t('screen.settings.report.issue')} style={{ opacity: flagged ? 1 : 0.7 }} onClick={() => { setFlagged(true); toast(t('level.check.flagged')); }}><Icon name="ic_white_flag_24" color={flagged ? 'var(--brand)' : 'currentColor'} /></button><Close onClick={() => { save('skipped'); onDone(); }} /></>}>
      <Bar value={(index + (picked === null ? 0 : 1)) / data.questions.length} />
      <div className="level-question slide" key={q.id}><p className="muted">{data.types[q.type]}</p><h1>{t('level.check.quote', q.prompt)}</h1>
        <div className="options">{order![index]!.map((o) => <button key={o} className={`option${picked !== null && o === q.answer ? ' right' : picked === o ? ' wrong' : ''}`} disabled={picked !== null} onClick={() => choose(o)}>{q.options[o]}</button>)}</div></div>
      <div className="bottom"><button className="btn text block" style={{ color: 'var(--text)' }} disabled={picked !== null} onClick={() => choose(null)}>{t('level.check.dont.know')}</button></div></Page>);
}
/** The line that rises from "Today" to the goal (LevelGrowthView). */
function Growth() {
  const W = 320, H = 220, y = (x: number) => H * (0.62 - 0.5 * (x ** 3 * 0.85 + x * 0.15)), line = (from: number, to: number) => Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60).map((x) => `${(x * W).toFixed(1)},${y(x).toFixed(1)}`).join(' L');
  const now = 0.2 * W, goal = 0.78 * W, top = y(0.78);
  return (
    <svg className="growth" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('level.check.result.today')}><defs><linearGradient id="growth-line"><stop stopColor="#b8e01a" /><stop offset="1" stopColor="#d7ff19" /></linearGradient><linearGradient id="growth-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#8cbe1e" stopOpacity=".35" /><stop offset="1" stopColor="#8cbe1e" stopOpacity="0" /></linearGradient></defs>
      <path className="late" d={`M${goal},${H} L${line(0.78, 1)} L${W},${H}Z`} fill="url(#growth-fill)" /><path className="line" d={`M${line(0, 1)}`} pathLength={1} fill="none" stroke="url(#growth-line)" strokeWidth={3} strokeLinecap="round" />
      <circle cx={now} cy={y(0.2)} r={4} fill="#d7ff19" /><text x={now} y={y(0.2) + 24} textAnchor="middle" fontSize={11} fill="#fffa">{t('level.check.result.today')}</text>
      <g className="late"><path d={`M${goal},${top}V${H * 0.8}`} stroke="#d7ff196e" strokeDasharray="3 3" /><circle cx={goal} cy={top} r={12} fill="#d7ff19" /><path d={`M${goal - 5},${top + 0.2} L${goal - 1.2},${top + 4} L${goal + 5.4},${top - 3.6}`} fill="none" stroke="#1b2a12" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" /></g></svg>);
}
export function LevelCheckPage() {
  const back = useBack('/settings'), { data } = useLoad(() => backend.state.englishLevel(), []);
  return data ? <LevelCheck declared={data} onDone={back} /> : <Page back><Loading /></Page>;
}
