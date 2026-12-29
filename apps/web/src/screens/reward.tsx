/** After an episode: the right words, then fluency and intonation, then the pronunciation. Port of the module `reward`. */
import { contentUrl } from '@lolaspeak/platform';
import { effect } from '@lolaspeak/speech';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { oneOf, t, type TextKey } from '../i18n.ts';
import { LOSCAR } from '../settings.ts';
import { Icon, Loading, Loscar, Page, ScoreRing, toast, useLoad } from '../ui.tsx';
import { useJourneyItem } from './journey.tsx';

export interface EpisodeResult {
  quality: number; /** The first Loscar of this episode. */ first: boolean;
  /** The means of the phrases that were scored. */ scores: { accent: number; fluency: number; intonation: number } | null;
  /** The pronunciation was practiced from here. */ improved?: boolean;
}

/** A film on black over the page: only its light is seen. It has its own sound. */
function Film({ name, className }: { name: string; className: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const v = ref.current!; v.play().catch(() => { v.muted = true; v.play().catch(() => undefined); }); }, []);
  return <video ref={ref} className={`film ${className}`} src={contentUrl(`video/${name}.mp4`)} playsInline aria-hidden onEnded={(e) => { if (className === 'whole') { e.currentTarget.muted = true; void e.currentTarget.play(); } }} />;
}
/** Four pieces of an arc light up one after the other. Port of DiscreteArcProgress. */
function Level({ value, icon, label, onEnd }: { value: number; icon: string; label: string; onEnd?: () => void }) {
  const [n, setN] = useState(0), end = useRef(onEnd); end.current = onEnd;
  const all = Math.min(4, Math.max(0, Math.ceil(value / 25)));
  useEffect(() => { if (n >= all) { end.current?.(); return; } const x = setTimeout(() => setN(n + 1), 400); return () => clearTimeout(x); }, [n, all]);
  return (
    <div className="level-arc" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={4} aria-valuenow={all}>
      <svg viewBox="0 0 200 104" aria-hidden><defs><linearGradient id="arc" gradientUnits="userSpaceOnUse" x1="0" y1="100" x2="137" y2="7"><stop stopColor="#ea6aff" /><stop offset=".38" stopColor="#7e83ff" /><stop offset=".66" stopColor="#2ed9ff" /><stop offset="1" stopColor="#9aff97" /></linearGradient></defs>
        {[0, 1, 2, 3].map((i) => <path key={i} d="M4 100A96 96 0 0 1 196 100" pathLength={400} strokeDasharray="96 400" strokeDashoffset={-i * 100 - 2} stroke={i < n ? 'url(#arc)' : '#ffffff22'} />)}</svg>
      <Icon name={icon} size={32} /><b>{label}</b></div>);
}
/** What the ends of the arc sound like. */
function Example({ file, name, good }: { file: string; name: TextKey; good?: boolean }) {
  const [on, setOn] = useState(false), stop = useRef(() => {}), timer = useRef(0);
  const quiet = () => { clearTimeout(timer.current); stop.current(); stop.current = () => {}; setOn(false); };
  useEffect(() => () => { clearTimeout(timer.current); stop.current(); }, []);
  const start = () => { stopExample.current?.(); stopExample.current = quiet; stop.current = effect(file); setOn(true); timer.current = window.setTimeout(quiet, 6000); };
  return <button className={`example${good ? ' right' : ''}`} aria-pressed={on} onClick={() => (on ? quiet() : start())}><i><Icon name={on ? 'pause' : 'ic_play_black_24'} size={18} color="#111" /></i>{t(name)}</button>;
}
const stopExample: { current: (() => void) | null } = { current: null };

function Levels({ fluency, intonation }: { fluency: number; intonation: number }) {
  const [second, setSecond] = useState(false);
  return (
    <div className="reward-levels">
      <section><Level value={fluency} icon="ic_arrow_progress" label={t('screen.smoothness.title')} onEnd={() => setSecond(true)} />
        <div className="ends"><Example file="choppy_audio_example.wav" name="screen.smoothness.choppy.button" /><Example good file="fluent_audio_example.wav" name="screen.smoothness.fluent.button" /></div><p className="muted small">{t('screen.reward.your.average.pace')}</p></section>
      <section><Level key={String(second)} value={second ? intonation : 0} icon="ic_wave_progress" label={t('screen.intonation.title')} />
        <div className="ends"><Example file="monotone_audio_example.wav" name="screen.intonation.monotone.button" /><Example good file="expressive_audio_example.wav" name="screen.intonation.expressive.button" /></div><p className="muted small pre">{t('screen.intonation.description')}</p></section>
    </div>);
}

export function EpisodeRewardPage() {
  const id = Number(useParams().id), [params] = useSearchParams(), navigate = useNavigate(), location = useLocation(), journey = useJourneyItem(`/episode/${id}`), { leave } = journey;
  const result = location.state as EpisodeResult | null, loscar = params.has('loscar'), improve = journey.id ? params.has('improve') : true;
  const { data, error } = useLoad(async () => {
    const e = await backend.speak.getEpisode(id), course = loscar && e.courseId !== null ? await backend.speak.getCourse(e.courseId) : null;
    // after the pronunciation practice: the mean of all phrases that were tried, as on Android
    const tried = result?.improved ? (await backend.speak.getPhrasesByEpisode(id)).flatMap((p) => (p.progress ? [p.progress.pronunciationQuality] : [])) : [];
    return { e, accent: tried.length ? Math.round(tried.reduce((a, b) => a + b, 0) / tried.length) : null, all: course?.episodes.length ?? 0, won: course?.episodes.filter((x) => (x.progress?.oscarQuality ?? 0) >= LOSCAR).length ?? 0 };
  }, [id]);
  const [step, setStep] = useState<'words' | 'levels' | 'accent'>(result?.improved ? 'accent' : 'words'), [over, setOver] = useState(false);
  const award = loscar && (result?.quality ?? 0) >= LOSCAR;
  const [title] = useState(() => oneOf(`episode.info.${loscar ? 'oscar' : 'practice'}.${(result?.quality ?? 0) >= 80 ? 'success' : 'failure'}`));
  useEffect(() => { if (!result) navigate(`/episode/${id}`, { replace: true }); }, [result, id, navigate]);
  useEffect(() => () => stopExample.current?.(), [step]);
  if (!result || !data) return <Page back><Loading error={error} /></Page>;
  const { e, all, won } = data, s = result.scores;
  const next = () => { if (step === 'words' && !loscar && s) setStep('levels'); else if (step === 'levels' && improve) setStep('accent'); else leave(); };
  const practice = () => { navigate(location.pathname + location.search, { replace: true, state: { ...result, improved: true } }); navigate(`/pronunciation/episode/${id}?again=1`); };
  const go = <button className="btn block" autoFocus onClick={next}>{t('common.continue')}</button>;
  /** All episodes of the course have their Loscar now. */
  const whole = award && result.first && all > 0 && won === all;
  const marked = award ? t('episode.reward.oscar.success.higlighted', won, all) : t('episode.reward.oscar.failure.higlighted');
  const [before = '', after = ''] = t(award ? 'episode.reward.oscar.success.description' : 'episode.reward.oscar.failure.description', '\u0001').split('\u0001');
  return (
    <Page fill back={leave} title={e.name} right={step === 'words' && <button className="btn text low" onClick={() => navigate(`/episode/${id}/practice${location.search}`, { replace: true })}><Icon name="ic_try_again_button" size={28} />{t('common.try.again')}</button>}>
      {step === 'words' && (whole ? <div className="reward"><Film name="oscar_congratulation_v1" className="whole" /><h1 className="pre rise">{t('episode.reward.congratulation.title')}</h1></div>
        : <div className="reward"><h1 className={over ? 'rise' : 'off'}>{title}</h1>
          <div className="row middle score">{loscar && <span className={`statue${over && !award ? ' gone' : ''}`}><Loscar value={all ? (won - (result.first && !over ? 1 : 0)) / all : 0} height={220} />{over && !award && <Film name="smoke_black" className="smoke" />}</span>}
            <span className="ring-of"><ScoreRing percent={result.quality} size={190} label={t('screen.reward.practice.correct')} {...(loscar ? { sound: 'drums.mp3' } : {})} onEnd={() => { setOver(true); if (!loscar) effect('success.mp3'); }} />{over && award && <Film name="explosion_with_audio" className="boom" />}</span></div>
          {loscar && <p className={over ? 'rise' : 'off'}>{before}<b className="mark-of">{marked}</b>{after}</p>}</div>)}
      {step === 'levels' && s && <Levels fluency={s.fluency} intonation={s.intonation} />}
      {step === 'accent' && s && <div className="reward"><h1 className="shine">{t('screen.pronunciation.score.header')}</h1><h2>{t('screen.pronunciation.score.title')}</h2>
        {result.improved ? <ScoreRing key="new" from={s.accent} percent={data.accent ?? s.accent} size={190} /> : <ScoreRing percent={s.accent} size={190} />}</div>}
      <div className="bottom">
        {step === 'accent' && !result.improved ? <><button className="btn block" autoFocus onClick={practice}>{t('screen.pronunciation.score.improve.button')}</button><button className="btn text block" onClick={leave}>{t('common.skip')}</button></> : go}
        {step === 'words' && !loscar && <button className="btn text block" onClick={() => { if (e.segmentProgress.length) navigate(`/episode/${id}/review`, { state: null }); else toast(t('web.empty')); }}>{t('screen.practice.review.title')}</button>}
      </div>
    </Page>);
}
