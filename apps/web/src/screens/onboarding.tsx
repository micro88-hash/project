/**
 * The first start, with the pages that the offline Android app shows: ShortOnboardingActivity (four intro pages), FirstLaunchActivity (level,
 * vocabulary test, topics, reminder, the program), the level check and EstimatedResultsActivity.
 */
import type { UserPreferencesRow } from '@lolaspeak/data';
import { contentUrl } from '@lolaspeak/platform';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { backend } from '../backend.ts';
import { language, LANGUAGES, setLanguage, t, type Language, type TextKey } from '../i18n.ts';
import { useServer } from '../server.ts';
import { canRemind, setReminder } from '../reminder.ts';
import { DEFAULT_TIME } from '../reminderPlan.ts';
import { settings, updateSettings } from '../settings.ts';
import { Icon, Loading, Lottie, Page, Pic, Ring, Segments, useLoad } from '../ui.tsx';
import { Invitation, LanguageTest, LevelCheck } from './tests.tsx';

const LanguageSelect = () => <select className="chip" aria-label={t('screen.settings.change.language.title')} style={{ border: 0 }} value={language()} onChange={(e) => setLanguage(e.target.value as Language)}>{Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>;

export function OnboardingPage() {
  const [intro, setIntro] = useState(!settings().introSeen);
  return intro ? <Intro onDone={() => { updateSettings({ introSeen: true }); setIntro(false); }} /> : <Questions />;
}

// ------------------------------------------------------------------ intro
const INTRO = [['speaking', 'onboarding.short.feedback.title', 'onboarding.short.feedback.subtitle'], ['words', 'onboarding.short.new.words.title', 'onboarding.short.new.words.subtitle'], ['brain', 'onboarding.short.exercise.title', 'onboarding.short.exercise.subtitle'], [null, 'onboarding.short.what.you.get.title', null]] as const;
const GET = [['1_1', 'tutor'], ['1_2', 'feedback'], ['1_3', 'vocabulary'], ['2_1', 'pronunciation'], ['2_2', 'grammar'], ['2_3', 'confidence']] as const;
function Intro({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(0), [video, title, text] = INTRO[n]!, navigate = useNavigate(), server = useServer();
  const next = () => (n + 1 < INTRO.length ? setN(n + 1) : onDone());
  return (
    <div className="intro" key={n}>{video && <IntroVideo name={video} />}
      <Segments total={INTRO.length} done={n + 1} />
      <div className="row between">{n > 0 ? <button className="icon-btn" aria-label={t('common.back')} onClick={() => setN(n - 1)}><Icon name="ic_arrow_back_white_24" /></button> : <span />}<LanguageSelect /></div>
      <h1 className="silver">{t(title)}</h1>{text && <p>{t(text)}</p>}
      {!video && <div className="get">{GET.map(([picture, what]) => <div className="row" key={picture}>{picture === '1_1' ? <Icon name="short_onboarding_what_you_get_1_1" size={72} /> : picture === '2_3' ? <Icon name="short_onboarding_what_you_get_2_3" size={72} /> : <img src={`/img/get_${picture}.webp`} alt="" width={72} height={72} />}<b>{t(`onboarding.short.what.you.get.${what}`)}</b></div>)}</div>}
      <button className="btn" autoFocus onClick={next}>{t('screen.practice.guide.control.next')}</button>
      {n === 0 && (server === 'ok' || server === 'down') && <button className="btn text" onClick={() => navigate('/account')}>{t('onboarding.have.account')}</button>}</div>);
}
/** The film of a page, then its second part again and again. */
function IntroVideo({ name }: { name: string }) {
  const [over, setOver] = useState(false), loop = useRef<HTMLVideoElement>(null), url = (n: string) => contentUrl(`video/short_onboarding_${n}.mp4`);
  return <><video src={url(name)} muted autoPlay playsInline preload="auto" onEnded={() => { setOver(true); void loop.current?.play(); }} /><video ref={loop} src={url(`${name}_loop`)} muted loop playsInline preload="auto" style={{ visibility: over ? 'visible' : 'hidden' }} /></>;
}

// ------------------------------------------------------------------ questions
interface Topic { id: number; title: string; icon?: string }
const STEPS = ['level', 'test', 'topics', 'reminder', 'personal', 'check', 'results'] as const;
const LEVELS = [['ZERO', 'english.level.zero', 'english.level.zero.subtitle', 'zero'], ['BEGINNER', 'english.level.beginner', 'english.level.beginner.subtitle', 'beginner'], ['INTERMEDIATE', 'english.level.intermediate', 'english.level.intermediate.subtitle', 'intermediate'], ['ADVANCED', 'english.level.advanced', 'english.level.advanced.subtitle', 'advanced']] as const;
/** The bar counts the pages before the program, as on Android. */
const Frame = ({ step, title, back, children, bottom }: { step: number; title?: string; back?: () => void; children: ReactNode; bottom: ReactNode }) => (
  <Page fill blue back={back ?? false} right={step === 0 && <LanguageSelect />}><Segments total={4} done={step + 1} /><div className="col grow" style={{ padding: '24px 0', gap: 18 }}>{title && <h1>{title}</h1>}{children}</div><div className="bottom">{bottom}</div></Page>);

function Questions() {
  const navigate = useNavigate();
  const { data, error } = useLoad(async () => {
    const [first, saved] = await Promise.all([backend.misc.getAssetJson('first_launch/first_launch.json') as Promise<{ topics: Topic[] }>, backend.misc.getPreferences()]);
    return { topics: first.topics, saved };
  }, []);
  const [index, setIndex] = useState(0), [p, setP] = useState<Partial<UserPreferencesRow>>({});
  useEffect(() => { if (data) setP(data.saved); }, [data]);
  useEffect(() => { scrollTo(0, 0); }, [index]);
  if (!data) return <Page><Loading error={error} /></Page>;
  const next = () => setIndex((i) => i + 1), back = () => setIndex(index - 1);
  const button = (text: string, press: () => void) => <button className="btn block" onClick={press}>{text}</button>, nextText = t('screen.practice.guide.control.next');
  switch (STEPS[index]!) {
    case 'level': {
      const level = p.englishLevel ?? 'INTERMEDIATE';
      const save = async () => { await backend.state.saveUsersLevel(level === 'ZERO' ? 'BEGINNER' : level as 'BEGINNER'); await backend.misc.updatePreferences({ englishLevel: level }); setP({ ...p, englishLevel: level }); next(); };
      return <Frame step={0} title={t('english.level.title')} bottom={button(nextText, () => void save())}><div className="options" role="radiogroup">{LEVELS.map(([l, title, text, image]) => <button key={l} role="radio" aria-checked={level === l} className={`option row${level === l ? ' picked' : ''}`} onClick={() => setP({ ...p, englishLevel: l })}><img src={`/img/${image}.webp`} alt="" width={48} /><span className="grow">{t(title)}<br /><span className="muted small">{t(text)}</span></span></button>)}</div></Frame>;
    }
    case 'test': return <TestInvitation onDone={next} back={back} />;
    case 'topics': {
      const on = (() => { try { return JSON.parse(p.topics ?? '[]') as number[]; } catch { return []; } })();
      const toggle = (id: number) => setP({ ...p, topics: JSON.stringify(on.includes(id) ? on.filter((x) => x !== id) : [...on, id]) });
      return <Frame step={2} title={t('onboarding.topic.list.header')} back={back} bottom={button(nextText, () => void backend.misc.updatePreferences({ topics: p.topics ?? '[]' }).then(next))}><div className="grid">{data.topics.map((x) => <button key={x.id} aria-pressed={on.includes(x.id)} className={`option row${on.includes(x.id) ? ' picked' : ''}`} onClick={() => toggle(x.id)}><Pic src={x.icon} icon="" style={{ width: 44, height: 44, borderRadius: 12, background: 'none', flex: 'none' }} /><span className="grow">{x.title}</span></button>)}</div></Frame>;
    }
    case 'reminder': return <ReminderTime time={p.notificationTime ?? DEFAULT_TIME} onDone={next} back={back} />;
    case 'personal': return <Personalizing onDone={next} />;
    case 'check': return <LevelCheck declared={p.englishLevel ?? null} onDone={next} />;
    case 'results': return <EstimatedResults goal={p.practiceGoal} onDone={() => navigate('/journey', { replace: true })} />;
  }
}
function TestInvitation({ onDone, back }: { onDone: () => void; back: () => void }) {
  const [started, setStarted] = useState(false);
  if (started) return <LanguageTest wordsOnly onDone={onDone} />;
  return (
    <Frame step={1} back={back} bottom={<><button className="btn block" onClick={() => setStarted(true)}>{t('personalizing.button.start')}</button><button className="btn text block" onClick={onDone}>{t('common.skip')}</button></>}>
      <Invitation title={t('onboarding.vocabulary.test.entrance.title')} text={t('onboarding.vocabulary.test.entrance.subtitle')} image="vocabulary_test" /></Frame>);
}
const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0')), MINUTES = ['00', '15', '30', '45'];
function ReminderTime({ time, onDone, back }: { time: string; onDone: () => void; back: () => void }) {
  const [[hour, minute], setTime] = useState(() => time.split(':') as [string, string]);
  useEffect(() => { if (!canRemind()) onDone(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const h = Number(hour), picture = h >= 6 && h < 12 ? 'sunrise' : h >= 12 && h < 18 ? 'afternoon' : h >= 18 ? 'sunset' : 'night';
  const pick = (value: string, all: string[], label: string, set: (x: string) => void) => <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>{(all.includes(value) ? all : [...all, value].sort()).map((x) => <option key={x}>{x}</option>)}</select>;
  return (
    <Frame step={3} back={back} bottom={<><button className="btn block" onClick={() => void setReminder(true, `${hour}:${minute}`).then(onDone)}>{t('screen.practice.guide.control.next')}</button><button className="btn text block" onClick={onDone}>{t('common.skip')}</button></>}>
      <div className="center col" style={{ margin: 'auto', alignItems: 'center', gap: 20 }}><h1>{t('notifications.request.title')}</h1><img key={picture} className="appear" src={`/img/first_launch_${picture}.webp`} alt="" width={240} /><p>{t('notifications.request.reminder')}</p>
        <div className="time">{pick(hour, HOURS, t('notifications.request.reminder'), (x) => setTime([x, minute]))}<b>:</b>{pick(minute, MINUTES, t('common.minutes.short'), (x) => setTime([hour, x]))}</div></div></Frame>);
}
const PHASES = [['personalizing.choosing.episodes', '#b1fb79'], ['personalizing.adding.chats', '#70c6f9'], ['personalizing.adding.interests', '#fe6e5a']] as const;
function Personalizing({ onDone }: { onDone: () => void }) {
  const [percent, setPercent] = useState(0);
  useEffect(() => {
    void backend.misc.updatePreferences({ onboardingFinishedAt: Date.now() }); // the questions are answered
    const from = performance.now(), timer = setInterval(() => { const x = Math.min(100, Math.round((performance.now() - from) / 60)); setPercent(x); if (x === 100) clearInterval(timer); }, 60);
    return () => clearInterval(timer);
  }, []);
  const ready = percent === 100, [text, color] = PHASES[percent >= 60 ? 2 : percent >= 30 ? 1 : 0]!;
  return (
    <Page fill><div className="col center" style={{ margin: 'auto', alignItems: 'center', gap: 28 }} role="status"><h2 key={ready ? 'ready' : text} className="appear" style={{ color: ready ? undefined : color }}>{t(ready ? 'personalizing.program.created' : text)}</h2><Ring value={percent / 100} size={220} /><p style={{ visibility: ready ? 'hidden' : undefined }}>{t('personalizing.creating.your.programm')}</p></div>
      <div className="bottom" style={{ visibility: ready ? undefined : 'hidden' }}><button className="btn block" onClick={onDone}>{t('screen.practice.guide.control.next')}</button></div></Page>);
}

/** What one reaches with 5, 15 or 30 minutes a day (PracticeGoal.kt). */
const REACHED: Record<string, number[]> = { MINUTES_5: [35, 48, 360], MINUTES_15: [105, 144, 1080], MINUTES_30: [210, 288, 2160] };
const RESULTS: { period: TextKey; n: number; color: string; pulse: string; what: TextKey; learn: TextKey; icon: string }[] = [
  { period: 'onboarding.estimated.results.header.week', n: 1, color: '#52a4ff', pulse: 'PulseBlue.json', what: 'common.plural.new.words.without.digits', learn: 'onboarding.estimated.results.learn.to.meet', icon: 'estimated_results_week_1' },
  { period: 'onboarding.estimated.results.header.week', n: 4, color: '#46ffaa', pulse: 'PulseGreen.json', what: 'common.plural.new.phrases.without.digits', learn: 'onboarding.estimated.results.learn.to.order', icon: 'estimated_results_week_4' },
  { period: 'onboarding.estimated.results.header.week', n: 12, color: '#f389ff', pulse: 'PulsePink.json', what: 'common.plural.minutes.of.speaking.without.digits', learn: 'onboarding.estimated.results.learn.to.talk', icon: 'estimated_results_week_12' },
  { period: 'onboarding.estimated.results.header.month', n: 12, color: '#d7ff19', pulse: 'PulseYellow.json', what: 'onboarding.estimated.results.subtitle_4', learn: 'onboarding.estimated.results.learn.to.speak', icon: 'estimated_results_month_12' }];
function EstimatedResults({ goal, onDone }: { goal: string | null | undefined; onDone: () => void }) {
  const [n, setN] = useState(0), r = RESULTS[n]!, reached = (REACHED[goal ?? ''] ?? REACHED.MINUTES_15!)[n];
  return (
    <Page fill blue back={n > 0 ? () => setN(n - 1) : false} title={t('onboarding.estimated.results.what.expect')}>
      <div className="card center" style={{ margin: 'auto 0', padding: '28px 20px' }}>
        <div className="col appear" key={`${n}a`} style={{ minHeight: 140 }}><h2 className="shine">{t(r.period, r.n)}</h2>{reached ? <><b style={{ fontSize: 64, lineHeight: 1, color: r.color }}>{reached}</b><p>{t(r.what, reached)}</p></> : <h1 style={{ color: r.color, padding: '20px 0' }}>{t(r.what)}</h1>}</div>
        <div className="wave"><Lottie name="FirstLaunchWave.json" at={n / 3} /><Lottie key={n} name={r.pulse} /></div>
        <div className="col appear" key={`${n}b`} style={{ alignItems: 'center' }}><Icon name={r.icon} size={140} /><b className="shine">{t('onboarding.estimated.results.learn.to')}</b><p className="strong">{t(r.learn)}</p></div></div>
      <div className="dots">{RESULTS.map((x, i) => <i key={x.icon} className={i === n ? 'on' : ''} />)}</div>
      <div className="bottom"><button className="btn block" autoFocus onClick={() => (n < 3 ? setN(n + 1) : onDone())}>{t('screen.practice.guide.control.next')}</button></div></Page>);
}
