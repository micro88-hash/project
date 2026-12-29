/** Practice with an episode: the training and the Loscar mode. Port of the module `practice`. */
import type { Episode, Segment } from '@lolaspeak/data';
import { resolveMedia, saveRecording } from '@lolaspeak/platform';
import { heardWords, loudness, MicrophoneError, play, release, speedUp, startRecording, stopPlaying, toWav, transcribe, warmUp, type Recording } from '@lolaspeak/speech';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { Counter } from '../counter.tsx';
import { t } from '../i18n.ts';
import { ReportButton } from '../report.tsx';
import { BEGINNER_SENSITIVITY, LOSCAR, updateSettings, useSettings, type PracticeMode } from '../settings.ts';
import { askMicrophone, flame } from '../speaking.tsx';
import { Tour } from '../tour.tsx';
import { Bar, Confirm, Icon, Loading, Page, Pic, sayText, Sheet, toast, useLoad, usePlaying, usePracticeTime, useStopSound } from '../ui.tsx';
import { AddWordsButton } from './collections.tsx';
import { useJourneyItem } from './journey.tsx';
import { scorePhrase } from './pronunciation.tsx';
import type { EpisodeResult } from './reward.tsx';

const norm = (w: string) => w.toLowerCase().replaceAll('\u2019', "'").replace(/[^a-z0-9']/g, '');
const MODES: PracticeMode[] = ['READ_SPEAK', 'LISTEN_SPEAK', 'HIDDEN_WORDS'];
const MODE: Record<PracticeMode, { icon: string; label: () => string }> = {
  READ_SPEAK: { icon: 'ic_read_speak', label: () => t('screen.practice.header.mode.read.and.speak') }, LISTEN_SPEAK: { icon: 'ic_listen_speak', label: () => t('screen.practice.header.mode.listen.and.speak') }, HIDDEN_WORDS: { icon: 'ic_hidden_words', label: () => t('screen.practice.header.mode.hidden.words') },
};
/** LEAD: the microphone opens before the line; EARLY: how much sooner than the actor the learner may start (Loscar mode). */
const SLOW = 0.75, LEAD = 0.9, EARLY = 0.5, TAIL = 0.25;
interface Done { segmentId: number; file: string | null; recognizedText: string; quality: number }
interface Score { quality: number; fluency: number; intonation: number }
const mean = (list: number[]) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0);

/** The words of a line: colored when they were checked. `veil` are the words to remember, `onWord` makes them buttons. */
export function Phrase({ text, heard, veil, look, onWord }: { text: string; heard?: boolean[] | null; veil?: string[]; /** The covered words come and go. */ look?: boolean; onWord?: (word: string) => void }) {
  const covered = useMemo(() => new Set((veil ?? []).map(norm)), [veil]);
  return <>{text.split(/\s+/).filter(Boolean).map((w, i) => {
    const c = heard ? (heard[i] ? 'good' : 'bad') : covered.has(norm(w)) ? (look ? 'veil look' : 'veil') : '';
    return <span key={i}>{onWord ? <button className={`w ${c}`} onClick={() => onWord(w)}>{w}</button> : <span className={c}>{w}</span>} </span>;
  })}</>;
}
/** The line of somebody else: the words light up as they are said. */
function Said({ s, time }: { s: Segment; time: number }) {
  const n = s.aligned.length ? s.aligned.filter((x) => x.start <= time - s.startTime / 1000).length : Infinity;
  return <span className="reading">{s.text.split(' ').map((w, i) => <span key={i} className={i < n ? 'on' : ''}>{w} </span>)}</span>;
}
/** Listen and speak: instead of its text the line has its sound. Port of the wave with AudioWaveView. */
function Wave({ url, s, rate }: { url: string; s: Segment; rate: number }) {
  const from = s.startTime / 1000, long = (s.endTime - s.startTime) / 1000, on = usePlaying() === 'native';
  const { data: bars } = useLoad(() => loudness(url, from, from + long, 32), [url, s.id]);
  const [part, setPart] = useState(0), here = useRef(0);
  const show = (x: number) => { here.current = x; setPart(x); };
  const start = () => play(url, { key: 'native', from: from + here.current * long, to: from + long + 0.15, rate, onTime: (now) => show(Math.min(1, Math.max(0, (now - from) / long))) }).then((end) => { if (end) show(0); });
  const run = useRef(start); run.current = start;
  useEffect(() => { void run.current(); }, [s.id]);
  return (
    <div className="wave-box"><button className="icon-btn" aria-label={t(on ? 'web.pause' : 'screen.watch.header.play')} onClick={() => { if (on) stopPlaying(); else void start(); }}><Icon name={on ? 'pause' : 'ic_play_black_24'} size={22} color="#111" /></button>
      <button className="bars" aria-hidden tabIndex={-1} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); show((e.clientX - r.x) / r.width); void start(); }}>
        {(bars ?? new Array<number>(32).fill(0)).map((h, i) => <i key={i} className={i / 32 < part ? 'on' : ''} style={{ height: 3 + h * 23 }} />)}</button></div>);
}

/** Subtitles, translation (when the episode has one) and reports. */
export function FilmSettings({ e, line, where = 'episode', onClose }: { e: Pick<Episode, 'name' | 'segments'>; line: Segment | null | undefined; where?: string; onClose: () => void }) {
  const saved = useSettings();
  return (
    <Sheet title={t('screen.setting.title')} onClose={onClose}>
      <label className="item"><span className="grow">{t('screen.practice.modal.settings.show.virtual.companion.phrases')}</span><input type="checkbox" className="switch" checked={saved.subtitles} onChange={(x) => updateSettings({ subtitles: x.target.checked })} /></label>
      {e.segments.some((s) => s.translation) && <label className="item"><span className="grow">{t('screen.practice.modal.settings.show.virtual.companion.translations')}</span><input type="checkbox" className="switch" checked={saved.translations} onChange={(x) => updateSettings({ translations: x.target.checked })} /></label>}
      <div className="item"><span className="grow">{t('screen.settings.report.issue')}</span><ReportButton where={where} what={() => [e.name, line?.text].filter(Boolean).join(': ')} /></div></Sheet>);
}

type Stage = 'loading' | 'counter' | 'playing' | 'paused' | 'ready' | 'opening' | 'speaking' | 'checking' | 'result' | 'saving';

/** Port of PracticeInteractor: the soundtrack plays, and the learner speaks the lines of the main character. */
export function EpisodePage() {
  const id = Number(useParams().id), [params] = useSearchParams(), navigate = useNavigate(), { search } = useLocation(), journey = useJourneyItem(`/episode/${id}`), { leave } = journey;
  usePracticeTime(); useStopSound();
  const loscar = params.has('loscar'), saved = useSettings();
  const { data: e, error } = useLoad(() => backend.speak.getEpisode(id), [id]);
  const readOnly = params.has('read') || e?.readAndSpeakOnly === true, list = e?.segments ?? [];
  const [stage, setStageState] = useState<Stage>('loading'), [time, setTime] = useState(0), [line, setLineState] = useState<Segment | null>(null);
  const [mode, setMode] = useState<PracticeMode>(saved.practiceMode), [heard, setHeard] = useState<boolean[] | null>(null);
  const [slow, setSlow] = useState(false), [level, setLevel] = useState(0), [sheet, setSheet] = useState<'leave' | 'settings' | 'modes' | 'words' | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null), alive = useRef(true), rate = useRef(1), timer = useRef(0), goesOn = useRef(false);
  /** The number of the line that was reached last, and the first one whose own line is still to be recorded (Loscar mode). */
  const at = useRef(-1), ahead = useRef(0), stageRef = useRef<Stage>('loading'), lineRef = useRef<Segment | null>(null);
  const recording = useRef<{ r: Recording; s: Segment; from: number; rate: number } | null>(null), opening = useRef<number | null>(null);
  const done = useRef(new Map<number, Done>()), tries = useRef(new Map<number, number>()), scores = useRef(new Map<number, Score>());
  const checks = useRef<Promise<unknown>[]>([]), scoring = useRef<Promise<unknown>>(Promise.resolve()), bag = useRef<PracticeMode[]>([]), lines = useRef(0);
  const setStage = (s: Stage) => { stageRef.current = s; if (alive.current) setStageState(s); };
  const setLine = (s: Segment | null) => { lineRef.current = s; setLineState(s); };

  useEffect(() => {
    alive.current = true;
    void warmUp.speech().catch(console.error);
    return () => { alive.current = false; clearTimeout(timer.current); recording.current?.r.cancel(); audio.current?.pause(); audio.current = null; release.pronunciation(); };
  }, []);
  const fail = useCallback((x: unknown) => {
    console.error(x);
    if (alive.current) toast(x instanceof MicrophoneError ? t(x.denied ? 'web.mic.denied' : 'web.mic.failed') : t('web.speech.failed'));
  }, []);

  // the question for the microphone comes before the show and not in it
  useEffect(() => {
    if (!e) return;
    const a = audio.current = new Audio(resolveMedia(e.audio) ?? undefined); a.preload = 'auto'; a.preservesPitch = true;
    if (readOnly) setMode('READ_SPEAK');
    void Promise.all([askMicrophone(), loscar ? warmUp.speech().catch(fail) : null]).then(([ok]) => {
      if (!alive.current) return;
      if (!ok) { toast(t('web.mic.denied')); if (loscar) { leave(); return; } }
      setStage('counter');
    });
    return () => a.pause();
  }, [e]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the soundtrack
  const go = () => {
    const a = audio.current;
    if (!a) return;
    a.playbackRate = rate.current; setStage('playing');
    a.play().catch((x: DOMException) => {
      if (x.name === 'AbortError' || !alive.current) return;
      if (stageRef.current === 'playing') setStage('paused'); // a browser that wants a press first
      if (x.name !== 'NotAllowedError') fail(x);
    });
  };
  const drop = () => { recording.current?.r.cancel(); recording.current = null; opening.current = null; setLevel(0); };
  /** Everything waits. It goes on from the start of the line. */
  const hold = () => {
    clearTimeout(timer.current);
    const a = audio.current, s = list[at.current], now = stageRef.current;
    if (!a || (now !== 'playing' && now !== 'speaking' && now !== 'opening')) return;
    a.pause(); drop();
    const inside = !!s && a.currentTime * 1000 <= s.endTime;
    if (inside && a.currentTime * 1000 > s.startTime) a.currentTime = s.startTime / 1000;
    setTime(a.currentTime); setHeard(null);
    setStage(inside && s.recognition ? 'ready' : 'paused');
  };
  const holdRef = useRef(hold); holdRef.current = hold;
  useEffect(() => { const hide = () => { if (document.hidden) holdRef.current(); }; document.addEventListener('visibilitychange', hide); return () => document.removeEventListener('visibilitychange', hide); }, []);
  /** To the start of a line, also of the one that is there now. In Loscar mode the microphone needs a moment before the learner's line. */
  const jump = (i: number) => {
    clearTimeout(timer.current); drop(); stopPlaying(); setHeard(null);
    if (i >= list.length) { void finish(); return; }
    at.current = i - 1; ahead.current = i; setLine(null);
    audio.current!.currentTime = i < 0 ? 0 : Math.max(0, list[i]!.startTime / 1000 - (loscar && list[i]!.recognition ? LEAD * rate.current : 0));
    go();
  };
  const back = () => { const i = at.current; jump(i > 0 && audio.current!.currentTime * 1000 - list[i]!.startTime <= 1000 ? i - 1 : i); };
  const goOn = () => {
    clearTimeout(timer.current); stopPlaying();
    const a = audio.current!, end = list[at.current]!.endTime / 1000;
    if (a.ended || end >= (a.duration || e!.duration) - 0.05) { void finish(); return; }
    if (a.currentTime < end) a.currentTime = end;
    ahead.current = at.current + 1; setHeard(null); go();
  };
  const forward = () => { if (stage === 'ready' || stage === 'result') goOn(); else jump(at.current + 1); };
  const speed = () => {
    setSlow(!slow); rate.current = slow ? 1 : SLOW;
    if (stage === 'speaking' || stage === 'opening') hold(); // a recording has one speed
    else { drop(); if (audio.current) audio.current.playbackRate = rate.current; }
  };

  // ---- the learner
  /** Records from now on. `from` is the time of the soundtrack at the first sample. False: something else was pressed meanwhile. */
  const open = async (s: Segment) => {
    opening.current = s.id;
    const a = audio.current!, fast = rate.current;
    let started!: () => void;
    const first = new Promise<void>((r) => { started = r; });
    const r = await startRecording({ overSound: true, maxMs: ((s.endTime - s.startTime) / 1000 / fast + LEAD + 6) * 1000, onLevel: (l) => { started(); if (alive.current) setLevel(l); } });
    if (alive.current && opening.current === s.id) await first;
    if (!alive.current || opening.current !== s.id) { r.cancel(); return false; }
    // the first message carries 0.1 s of sound that was there before it
    recording.current = { r, s, rate: fast, from: a.currentTime - (a.paused ? 0 : 0.1 * fast) };
    return true;
  };
  /** The sound of the line: saved at the normal speed, so that the review can place it at the start of the line. */
  const cut = async (): Promise<{ pcm: Float32Array; s: Segment } | null> => {
    const x = recording.current;
    recording.current = null; opening.current = null; setLevel(0);
    if (!x) return null;
    x.r.stop();
    const all = await x.r.result;
    if (!all) return null;
    const start = Math.round(((x.s.startTime / 1000 - x.from) / x.rate - (loscar ? EARLY : 0)) * 16_000);
    let pcm = start >= 0 ? all.subarray(start) : all;
    if (start < 0) { pcm = new Float32Array(all.length - start); pcm.set(all, -start); }
    return { pcm: x.rate < 1 ? speedUp(pcm, 1 / x.rate) : pcm.slice(), s: x.s };
  };
  const check = async ({ pcm, s }: { pcm: Float32Array; s: Segment }) => {
    const text = (await transcribe(pcm)).trim(), words = heardWords(text, s.text), percent = words.length ? words.filter(Boolean).length / words.length * 100 : 0;
    const n = (tries.current.get(s.id) ?? 0) + 1;
    tries.current.set(s.id, n);
    const file = text && !loscar ? await saveRecording(`audio-files/local/episode/${id}_${s.id}.wav`, await toWav(pcm)) : null;
    done.current.set(s.id, { segmentId: s.id, file, recognizedText: text, quality: percent });
    // the pronunciation is scored behind the scenes, one phrase after the other
    if (file && s.phraseId && s.transcription) scoring.current = scoring.current.then(async () => { const r = await scorePhrase(s.phraseId!, s.transcription!, pcm, BEGINNER_SENSITIVITY); scores.current.set(s.phraseId!, { quality: r.score, fluency: r.fluency * 100, intonation: r.intonation }); }).catch(console.error);
    /** Nothing was heard: the line comes again, at most twice. */
    return { text, words, percent, again: !text && n < 3 };
  };
  const speak = async () => {
    const s = list[at.current]!, a = audio.current!;
    stopPlaying(); setHeard(null); setStage('opening');
    a.currentTime = s.startTime / 1000; a.playbackRate = rate.current;
    try { if (await open(s)) { setStage('speaking'); await a.play(); } } catch (x) { if (!alive.current || (x as Error).name === 'AbortError') return; fail(x); drop(); setStage('ready'); }
  };
  /** Training: the end of the learner's line, or a press on the button before it. */
  const spoken = async () => {
    if (stageRef.current !== 'speaking') return;
    setStage('checking'); audio.current!.pause();
    const s = list[at.current]!;
    try {
      const c = await cut(), r = c && await check(c);
      if (!alive.current) return;
      if (!r) { setStage('ready'); return; }
      if (r.again) { audio.current!.currentTime = s.startTime / 1000; toast(t('web.nothing_heard')); setStage('ready'); return; }
      setHeard(r.words); setStage('result');
      if (r.percent === 100) flame();
      timer.current = window.setTimeout(() => { if (alive.current && stageRef.current === 'result' && !document.hidden) goOnRef.current(); }, r.percent === 100 ? 900 : 2500);
    } catch (x) { fail(x); if (alive.current) setStage('ready'); }
  };
  const goOnRef = useRef(goOn); goOnRef.current = goOn;
  const jumpRef = useRef(jump); jumpRef.current = jump;
  /** Loscar mode: the line is checked while the show goes on. */
  const judge = async (i: number) => {
    const c = await cut(), r = c && await check(c);
    if (!r || !alive.current) return;
    if (r.again) { if (stageRef.current === 'playing' && at.current <= i + 1) { toast(t('web.nothing_heard')); jumpRef.current(i); } return; }
    if (at.current === i) setHeard(r.words);
    if (r.percent === 100) flame();
  };

  // ---- the show
  /** A new line. With "Shuffle" every line after the first has another mode: all three, then again. */
  const enter = (i: number) => {
    const s = list[i]!;
    at.current = i; setLine(s); setHeard(null);
    if (!s.recognition || loscar) return;
    const a = audio.current!; a.pause(); a.currentTime = s.startTime / 1000;
    if (!readOnly && saved.shuffleModes && lines.current > 0) {
      if (!bag.current.length) bag.current = [...MODES];
      setMode(bag.current.splice(Math.floor(Math.random() * bag.current.length), 1)[0]!);
    }
    lines.current++; setStage('ready');
  };
  /** Called on every frame while the soundtrack plays. */
  const follow = () => {
    const a = audio.current;
    if (!a || !e) return;
    const ms = a.currentTime * 1000, mine = recording.current;
    setTime(a.currentTime);
    if (mine && (a.ended || ms >= mine.s.endTime + TAIL * 1000)) {
      if (!loscar) { void spoken(); return; }
      const i = list.indexOf(mine.s);
      ahead.current = i + 1; setStage('playing'); checks.current.push(judge(i).catch(fail));
    }
    if (stageRef.current === 'speaking') return;
    if (a.ended) { void finish(); return; }
    const own = list.findIndex((s, i) => i > at.current && s.recognition && s.startTime <= ms); // is never jumped over
    const i = own >= 0 ? own : list.findIndex((s) => ms >= s.startTime && ms <= s.endTime);
    if (i >= 0 && i !== at.current) enter(i);
    else if (i < 0 && lineRef.current && ms > lineRef.current.endTime + 300) setLine(null);
    if (!loscar || stageRef.current !== 'playing') return;
    if (recording.current) { if (recording.current.s === list[at.current]) setStage('speaking'); }
    else if (opening.current === null) {
      const next = list.find((s, n) => s.recognition && n >= ahead.current);
      if (next && ms >= next.startTime - LEAD * 1000 * rate.current) void open(next).catch((x: unknown) => { fail(x); hold(); });
    }
  };
  const followRef = useRef(follow); followRef.current = follow;
  useEffect(() => {
    let frame = 0;
    const tick = () => { followRef.current(); frame = requestAnimationFrame(tick); };
    if (stage === 'playing' || stage === 'speaking') frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [stage]);

  const finish = async () => {
    if (stageRef.current === 'saving') return;
    setStage('saving'); audio.current?.pause(); drop();
    try {
      await Promise.all(checks.current);
      const said = [...done.current.values()], own = list.filter((s) => s.recognition).length, q = said.reduce((n, x) => n + x.quality, 0);
      const quality = Math.round(q / Math.max(1, loscar ? own : said.length)); // the Loscar needs all lines
      await scoring.current;
      await backend.speak.saveEpisodeInfoProgress({ episodeId: id, ...(loscar ? { oscarQuality: quality } : { trainingQuality: quality, segments: said }), journeyUnitId: journey.unitId ?? undefined });
      await journey.finish();
      const s = [...scores.current.values()], part = (k: keyof Score) => mean(s.map((x) => x[k]));
      const result: EpisodeResult = { quality, first: loscar && quality >= LOSCAR && (e!.progress?.oscarQuality ?? 0) < LOSCAR, scores: s.length ? { accent: part('quality'), fluency: part('fluency'), intonation: part('intonation') } : null };
      if (alive.current) navigate(`/episode/${id}/reward${search}`, { replace: true, state: result });
    } catch (x) { fail(x); if (alive.current) setStage('paused'); }
  };

  // ---- windows over the show
  const show = (x: NonNullable<typeof sheet>) => { goesOn.current = stageRef.current === 'playing'; hold(); stopPlaying(); setSheet(x); };
  const close = () => { setSheet(null); if (goesOn.current && stageRef.current === 'paused') go(); };
  const setModes = (practiceMode: PracticeMode, shuffleModes: boolean) => { updateSettings({ practiceMode, shuffleModes }); if (!shuffleModes) setMode(practiceMode); };

  if (!e) return <Page back><Loading error={error} /></Page>;
  if (stage === 'loading') return <Page back={leave} title={e.name}><Loading /></Page>;
  if (stage === 'counter') return <Page fill back={leave} title={e.name}><Counter title={e.name} subtitle={t(loscar ? 'screen.episodes.countdown.oscar.title' : 'screen.episodes.countdown.training.title')} onDone={go} onClose={leave} /></Page>;
  const mine = line?.recognition === true && (stage !== 'playing' || loscar), native = resolveMedia(e.nativeAudio) ?? resolveMedia(e.audio)!, waits = stage === 'ready';
  const seen: PracticeMode = loscar && mode === 'LISTEN_SPEAK' ? 'READ_SPEAK' : mode, listen = mine && waits && seen === 'LISTEN_SPEAK';
  const veil = !mine || seen === 'READ_SPEAK' ? [] : seen === 'LISTEN_SPEAK' ? line.listenAndSpeak : line.hiddenWords;
  const busy = stage === 'opening' || stage === 'checking' || stage === 'saving', runs = stage === 'playing' || stage === 'speaking';
  const paused = stage === 'paused';
  const heart = (s: Segment) => s.phraseId !== null && <span className="heart"><AddWordsButton text={s.text} onOpen={() => { goesOn.current = stageRef.current === 'playing'; hold(); }} onClose={close} /></span>;
  return (
    <Page fill back={() => show('leave')} title={e.name} right={<button className="icon-btn gear" aria-label={t('screen.setting.title')} title={t('screen.setting.title')} onClick={() => show('settings')}><Icon name="ic_setting" size={36} /></button>}>
      <div className={`stage${mine ? ' mine' : ''}`}><Pic src={e.cover} icon="ic_journey_episode_32" size={56} />
        <button className="touch" aria-label={t(runs ? 'web.pause' : 'screen.watch.header.play')} onClick={() => { if (runs || stage === 'opening') hold(); else if (paused) go(); }}>{paused && <Icon name="ic_play_48" size={72} />}</button>
        <span className="chip top">{loscar ? t('episode.info.oscar.mode.title') : <><Icon name={MODE[mode].icon} size={18} />{MODE[mode].label().replace('\n', ' ')}</>}</span>
        {line?.text && !line.recognition && saved.subtitles && <div className="subs"><span>{heart(line)}<Said s={line} time={time} /></span>{saved.translations && line.translation && <p>{line.translation}</p>}</div>}
      </div>
      <div style={{ margin: '10px 0' }}><Bar value={time / (audio.current?.duration || e.duration)} color="var(--episodes)" /></div>
      <div className="col center my-line">
        {listen ? <Wave key={line.id} url={native} s={line} rate={slow ? SLOW : 1} /> : mine && <div className="row middle">{waits && heart(line)}
          <p className="phrase"><Phrase text={line.text} heard={heard} veil={veil} look={waits || loscar} {...(waits ? { onWord: (w: string) => void sayText(w, { slow: false }) } : {})} /></p>
          {waits && <Listen url={native} s={line} rate={slow ? SLOW : 1} />}</div>}
        {mine && saved.translations && line.translation && <p className="muted">{line.translation}</p>}
      </div>
      <div className="bottom center">
        {stage === 'saving' ? <><div className="spinner" /><p className="muted">{t('web.checking')}</p></>
          : stage === 'result' ? <div className="row"><button className="btn second grow" onClick={() => jump(at.current)}>{t('common.try.again')}</button><button className="btn grow" onClick={goOn}>{t('screen.practice.guide.control.next')}</button></div>
          : <div className="deck">
            <button className="icon-btn" disabled={busy} aria-label={t('web.line.before')} title={t('web.line.before')} onClick={back}><Icon name="ic_rewind_arr_back" size={44} /></button>
            {!loscar && !readOnly ? <button className="icon-btn modes" disabled={busy} aria-label={t('screen.practice.mode.selector.no.shuffle.title')} title={t('screen.practice.mode.selector.no.shuffle.title')} onClick={() => show('modes')}><Icon name={saved.shuffleModes ? 'ic_shuffle_dialog' : MODE[saved.practiceMode].icon} size={32} /></button> : <i />}
            {mine || busy ? <button className={`mic${stage === 'speaking' ? ' on' : ''}${busy ? ' busy' : ''}`} disabled={busy || (loscar && stage === 'speaking')} aria-label={stage === 'speaking' ? t('web.recording') : t('screen.pronunciation.tooltips.mic.tooltip')} onClick={() => void (stage === 'speaking' ? spoken() : speak())}>
              {stage === 'speaking' && line && <svg className="time-left" viewBox="0 0 108 108" aria-hidden><circle cx={54} cy={54} r={52} /><circle cx={54} cy={54} r={52} pathLength={100} style={{ '--ms': `${(line.endTime - line.startTime) / (slow ? SLOW : 1)}ms` } as React.CSSProperties} /></svg>}
              {stage === 'speaking' && <span className="halo" style={{ transform: `scale(${1.05 + Math.min(1, level * 2.5) * 0.7})` }} />}
              {busy ? <span className="spinner" /> : <Icon name={stage === 'speaking' && !loscar ? 'ic_stop' : 'ic_mic_40_white'} size={stage === 'speaking' && !loscar ? 26 : 40} color={stage === 'speaking' ? '#fff' : '#111'} />}</button>
              : <button className="mic quiet" aria-label={t(runs ? 'web.pause' : 'screen.watch.header.play')} onClick={() => (runs ? hold() : go())}><Icon name={runs ? 'pause' : 'ic_play_48'} size={36} /></button>}
            <button className="icon-btn speed" disabled={busy} aria-pressed={slow} aria-label={t('video.hint.slow.down')} title={t('video.hint.slow.down')} onClick={speed}><Icon name={slow ? 'ic_75x' : 'ic_1x'} /></button>
            <button className="icon-btn" disabled={busy || stage === 'speaking'} aria-label={waits ? t('common.skip') : t('web.line.next')} title={waits ? t('common.skip') : t('web.line.next')} onClick={forward}><Icon name="ic_rewind_arr_back" size={44} style={{ transform: 'scaleX(-1)' }} /></button></div>}
      </div>
      {!loscar && !readOnly && <Tour id="practice-mode" when={(stage === 'playing' && !!line) || waits} hints={[{ at: '.deck .modes', text: t('video.hint.training.setting') }]} onStart={hold} onEnd={() => { if (stageRef.current === 'paused' && !document.querySelector('.sheet-back')) go(); }} />}
      {!loscar && <Tour id="press-to-speak" when={waits && line?.wizard === 'pressToSpeak'} hints={[{ at: '.deck .mic', text: t('wizard.practice.press.and.speak', 'Hey!') }]} />}
      {!loscar && <Tour id="subtitles-settings" when={stage === 'playing' && line?.wizard === 'subtitlesSettingsHollywood'} hints={[{ at: '.gear', text: t('wizard.practice.subtitles.settings') }]} onStart={hold} onEnd={() => { if (stageRef.current === 'paused' && !document.querySelector('.sheet-back')) go(); }} />}
      {sheet === 'leave' && <Confirm danger title={t('screen.practice.modal.exit.title')} text={t('screen.practice.modal.exit.description')} yes={t('screen.practice.modal.exit.button.close')} onYes={() => { goesOn.current = false; leave(); }} onClose={close} />}
      {sheet === 'settings' && <FilmSettings e={e} line={line} onClose={close} />}
      {sheet === 'modes' && <Sheet onClose={close}>
        <label className="item"><Icon name="ic_shuffle_dialog" /><span className="grow strong">{t('screen.practice.header.mode.shuffle')}</span><input type="checkbox" className="switch" checked={saved.shuffleModes} onChange={(x) => setModes(saved.practiceMode, x.target.checked)} /></label>
        <p className="muted center">{t(saved.shuffleModes ? 'screen.practice.mode.selector.shuffle.title' : 'screen.practice.mode.selector.no.shuffle.title')}</p>
        <div className="mode-list">{MODES.map((m) => <button key={m} aria-pressed={saved.practiceMode === m && !saved.shuffleModes} onClick={() => setModes(m, false)}><i><Icon name={MODE[m].icon} size={32} /></i><span className="pre">{MODE[m].label()}</span></button>)}</div>
        <button className="btn block" onClick={close}>{t('common.continue')}</button></Sheet>}
    </Page>);
}
/** Plays the line of the native speaker. */
function Listen({ url, s, rate }: { url: string; s: Segment; rate: number }) {
  const on = usePlaying() === 'native';
  return <button className="icon-btn" aria-pressed={on} aria-label={t('screen.watch.header.play')} title={t('screen.practice.review.voice.actor')}
    onClick={() => { if (on) stopPlaying(); else void play(url, { key: 'native', from: s.startTime / 1000, to: s.endTime / 1000 + 0.15, rate }); }}><Icon name={on ? 'ic_stop_intonation' : 'ic_sound'} size={30} color={on ? 'var(--brand)' : undefined} /></button>;
}
