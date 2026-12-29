/** Pronunciation cards and the page with the sounds of a phrase. Port of PronunciationInteractor and PronunciationDetailsInteractor. */
import type { Phrase as PhraseCard, TranscriptionElementInfo } from '@lolaspeak/data';
import { contentUrl, readRecording, resolveMedia, saveRecording } from '@lolaspeak/platform';
import { expression, loudness, play, processScore, release, scorePronunciation, stopPlaying, toWav, voiceUrl, warmUp, type ProcessedScore } from '@lolaspeak/speech';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { language, t } from '../i18n.ts';
import { ReportButton } from '../report.tsx';
import { BEGINNER_SENSITIVITY, END_OF_SPEECH_MS, phraseTimeout, sensitivity, SENSITIVITY, updateSettings, useSettings } from '../settings.ts';
import { cleaned, partsOf, spansOf, type Part } from '../sounds.ts';
import { cheer, Mic, useSpeaking } from '../speaking.tsx';
import { Tour } from '../tour.tsx';
import { Icon, Loading, Lottie, Marked, Page, SayButton, sayText, ScoreRing, Segments, SNAIL, useLoad, usePlaying, usePracticeTime, useStopSound } from '../ui.tsx';
import { AddWordsButton } from './collections.tsx';
import { useJourneyItem } from './journey.tsx';
import { Phrase } from './practice.tsx';

/** Scores a recording, saves the progress of the phrase and returns the colored transcription. Fluency goes from 0 to 1 as on Android, intonation from 0 to 100. */
export async function scorePhrase(phraseId: number, transcription: string, pcm: Float32Array, level = sensitivity()): Promise<ProcessedScore & { audio: string; fluency: number; intonation: number }> {
  const target = cleaned(transcription);
  const beginner = level === BEGINNER_SENSITIVITY;
  const r = await scorePronunciation(pcm, target);
  const result = processScore(target, level, r.char_levels_probs), intonation = expression(pcm);
  const audio = await saveRecording(`audio-files/local/pronunciation/${phraseId}.wav`, await toWav(pcm));
  await backend.speak.savePhraseProgress(phraseId, {
    pronunciationQuality: result.score, fluencyQuality: r.fluency, intonationQuality: intonation, results: r.result, phonemesProbabilities: r.char_levels_probs,
    englishLevel: beginner ? 'INTERMEDIATE' : 'ADVANCED', audioFile: audio,
  });
  return { ...result, audio, fluency: r.fluency, intonation };
}
export async function playRecording(path: string | null | undefined, key: string): Promise<boolean> {
  const wav = await readRecording(path);
  if (!wav) return false;
  const url = URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' }));
  try { return await play(url, { key }); } finally { URL.revokeObjectURL(url); }
}
const saved = (p: PhraseCard): ProcessedScore | null => (p.progress?.phonemesProbabilities
  ? processScore(cleaned(p.info.transcription), p.progress.englishLevel === 'INTERMEDIATE' ? BEGINNER_SENSITIVITY : SENSITIVITY, p.progress.phonemesProbabilities) : null);

interface Tried extends ProcessedScore { audio: string | null }
/** The result of this moment: its ring runs on from the one before. */
interface Fresh { id: number; from: number; n: number; over: boolean }

export function PronunciationPage() {
  const { packId, episodeId } = useParams(), [params] = useSearchParams(), journey = useJourneyItem(episodeId ? `/episode/${episodeId}` : '/packs');
  usePracticeTime(); useStopSound();
  const { beginnerModel } = useSettings();
  const { data, error } = useLoad(async () => {
    const [phrases, elements] = await Promise.all([
      packId ? backend.speak.getPhrasesByPack(Number(packId)) : backend.speak.getPhrasesByEpisode(Number(episodeId)).then((p) => ({ pack: null, phrases: p })),
      backend.speak.getTranscriptionElements()]);
    return { ...phrases, elements };
  }, [packId, episodeId]);
  const [index, setIndex] = useState(0), [results, setResults] = useState<Record<number, Tried>>({}), [fresh, setFresh] = useState<Fresh | null>(null);
  const [details, setDetails] = useState(false), [hard, setHard] = useState(false), [translated, setTranslated] = useState(false);
  const misses = useRef(0);
  useEffect(() => { void warmUp.pronunciation().catch(console.error); return () => release.pronunciation(); }, []);
  useEffect(() => {
    if (!data) return;
    setResults(Object.fromEntries(data.phrases.flatMap((p) => { const s = saved(p); return s ? [[p.info.id, { ...s, audio: p.progress!.audioFile }]] : []; })));
    const start = Number(params.get('phrase')), open = start ? data.phrases.findIndex((p) => p.info.id === start) : params.has('again') ? 0 : data.phrases.findIndex((p) => !p.progress);
    setIndex(Math.max(0, open));
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const phrase = data?.phrases[index], id = phrase?.info.id ?? 0, result = results[id];
  const speaking = useSpeaking(async (pcm) => {
    const r = await scorePhrase(id, phrase!.info.transcription, pcm);
    setFresh((x) => ({ id, from: Math.round(result?.score ?? 0), n: (x?.n ?? 0) + 1, over: false })); setResults((x) => ({ ...x, [id]: r }));
    if (r.score < 100 && !beginnerModel && ++misses.current >= 3) setHard(true);
  });
  const go = (i: number) => { speaking.cancel(); stopPlaying(); setFresh(null); setTranslated(false); setIndex(i); };
  const close = async () => { await journey.finish(); journey.leave(); };
  if (!data) return <Page back title={t('content.kind.pronunciation')}><Loading error={error} /></Page>;
  if (!phrase) return <Page back title={t('content.kind.pronunciation')}><p className="muted">{t('web.empty')}</p></Page>;
  if (details && result) return <Details result={result} text={phrase.info.text} elements={data.elements} onClose={() => setDetails(false)} />;

  const { text, audio } = phrase.info, transcription = cleaned(phrase.info.transcription), last = index === data.phrases.length - 1;
  const now = fresh?.id === id ? fresh : null, quiet = speaking.state === 'idle', percent = Math.round(result?.score ?? 0);
  const translation = language() !== 'en' && phrase.info.translation && phrase.info.translation.trim() !== text.trim() ? phrase.info.translation : null;
  const hold = (on: boolean) => () => setTranslated(on);
  return (
    <Page fill back={() => void close()} title={data.pack?.title ?? t('content.kind.pronunciation')} right={<><span className="muted">{index + 1}/{data.phrases.length}</span><ReportButton where="phrase" what={() => text} /></>}>
      <Segments total={data.phrases.length} done={index + 1} />
      <div className="levels-of" role="group" aria-label={t('screen.pronunciation.modal.subtitle.label')}>
        <button aria-pressed={beginnerModel} onClick={() => updateSettings({ beginnerModel: true })}>{t('screen.pronunciation.difficulty.switcher.regular.label')}</button>
        <button aria-pressed={!beginnerModel} onClick={() => updateSettings({ beginnerModel: false })}>{t('english.level.advanced')}</button></div>
      <div className="card say-card" key={id}>
        <span className="add"><AddWordsButton text={text} size={28} /></span>
        {translation && <button className="icon-btn translate" aria-label={t('screen.pronunciation.tooltips.translation.tooltip')} title={t('screen.pronunciation.tooltips.translation.tooltip')} onContextMenu={(e) => e.preventDefault()}
          onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerLeave={hold(false)} onPointerCancel={hold(false)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setTranslated(true); }} onKeyUp={hold(false)} onBlur={hold(false)}><Icon name="translate" size={26} /></button>}
        <div className="face">{result
          ? <ScoreRing key={now?.n ?? 0} percent={percent} from={now ? now.from : percent} ms={Math.abs(percent - (now?.from ?? percent)) * 15} size={148} sound=""
              onEnd={now ? () => { if (now.over) return; now.over = true; if (percent === 100) cheer(); setFresh({ ...now }); } : undefined} />
          : <Mouth text={text} />}
          {now?.over && percent === 100 && <Burst />}</div>
        <Speaker text={text} audio={audio} disabled={!quiet} />
        <p className="phrase">{translated ? translation : <Phrase text={text} {...(quiet ? { onWord: (w: string) => void sayText(w) } : {})} />}</p>
        <p className="ipa" lang="en-fonipa">{result && speaking.state !== 'recording' ? <Marked text={result.transcription} spans={spansOf(result)} /> : transcription}</p>
      </div>
      <div className="bottom">
        <div className="three">
          <span>{quiet && result?.audio && <span className="replay"><Replay path={result.audio} /></span>}</span>
          <Mic speaking={speaking} redo={!!result} options={() => ({ maxMs: phraseTimeout(transcription), endOfSpeechMs: END_OF_SPEECH_MS })} />
          <span>{quiet && result && <button className={`round details${percent < 100 ? ' pulse' : ''}`} aria-label={t('screen.pronunciation.tooltips.details.tooltip')} title={t('screen.pronunciation.tooltips.details.tooltip')} onClick={() => { stopPlaying(); setFresh(null); setDetails(true); }}><Icon name="sounds" size={30} /></button>}</span></div>
        <div className="row">{index > 0 && <button className="btn second grow" disabled={!quiet} onClick={() => go(index - 1)}>{t('common.back')}</button>}
          <button className="btn grow" disabled={!quiet || !result} onClick={() => (last ? void close() : go(index + 1))}>{t(last ? 'screen.practice.modal.exit.button.close' : 'screen.practice.guide.control.next')}</button></div>
      </div>
      {index === 0 && quiet && <Tour id="pron-mic" when={!result} hints={[{ at: '.three .mic', text: t('screen.pronunciation.tooltips.mic.tooltip') }]} />}
      <Tour id="pron-result" when={index === 0 && now?.over === true && quiet} hints={[{ at: '.say-card .ipa', text: t('screen.pronunciation.tooltips.pronunciation.tooltip') }, { at: '.details', text: t('screen.pronunciation.tooltips.details.tooltip') }]} />
      <Tour id="pron-second" when={index === 1 && quiet} hints={[{ at: '.say-card .add', text: t('screen.pronunciation.tooltips.favorites.tooltip') }, { at: '.translate', text: t('screen.pronunciation.tooltips.translation.tooltip') }]} />
      <Tour id="pron-replay" when={index > 0 && now?.over === true && quiet} hints={[{ at: '.replay', text: t('screen.pronunciation.tooltips.listen.record.tooltip') }]} />
      <Tour id="pron-hard" when={hard && now?.over === true && quiet} hints={[{ at: '.levels-of button', text: `${t('screen.pronunciation.modal.title.label')}\n${t('screen.pronunciation.modal.subtitle.label')}` }]} />
    </Page>
  );
}

function Burst() {
  const [on, setOn] = useState(true);
  return on ? <div className="burst"><Lottie name="Pronunciation_Congratulations.json" loop={false} onDone={() => setOn(false)} /></div> : null;
}
export function Replay({ path }: { path: string }) {
  const key = `rec|${path}`, on = usePlaying() === key;
  return <button className="icon-btn" aria-label={t('screen.pronunciation.tooltips.listen.record.tooltip')} title={t('screen.pronunciation.tooltips.listen.record.tooltip')} aria-pressed={on} onClick={() => (on ? stopPlaying() : void playRecording(path, key))}>
    <Icon name={on ? 'ic_stop_intonation' : 'voice'} size={30} color={on ? 'var(--brand)' : undefined} /></button>;
}

const speakerKeys = (text: string) => [`native|${text}`, `native-slow|${text}`] as const;
/** The native speaker, also slowly, with a wave that can be pressed. Port of NativeSpeakerPlayer. */
export function Speaker({ text, audio, disabled }: { text: string; audio: string | null; disabled?: boolean }) {
  const [normal, slow] = speakerKeys(text), key = usePlaying();
  const { data: url } = useLoad(async () => resolveMedia(audio) ?? await voiceUrl(text), [text, audio]);
  const { data: bars } = useLoad(async () => (url ? await loudness(url, 0, Infinity, 32) : null), [url]);
  const [part, setPart] = useState(0), here = useRef(0), length = useRef(0);
  const show = (x: number) => { here.current = x; setPart(x); };
  const run = (k: string) => {
    if (!url) return;
    void play(url, { key: k, rate: k === slow ? SNAIL : 1, from: here.current * length.current, onTime: (now, all) => { length.current = all; show(all ? now / all : 0); } }).then((end) => { if (end) show(0); });
  };
  const seek = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), to = Math.max(0, Math.min(1, (e.clientX - r.x) / r.width));
    if (length.current) { show(to); run(key === slow ? slow : normal); return; }
    if (url) void new Promise<number>((done) => { const a = new Audio(url); a.onloadedmetadata = () => done(a.duration); a.onerror = () => done(0); }).then((all) => { length.current = all; show(to); run(key === slow ? slow : normal); });
  };
  const button = (k: string, icon: string, label: string) => <button className="icon-btn" disabled={disabled || !url} aria-label={label} title={label} aria-pressed={key === k} onClick={() => { show(0); if (key === k) stopPlaying(); else run(k); }}><Icon name={key === k ? 'ic_stop_intonation' : icon} size={32} color={key === k ? 'var(--brand)' : undefined} /></button>;
  return (
    <div className={`speaker-of${disabled ? ' off' : ''}`}>{button(normal, 'ic_sound', t('screen.watch.header.play'))}
      <button className="bars" aria-hidden tabIndex={-1} disabled={disabled || !url} onClick={seek}>{(bars ?? new Array<number>(32).fill(0)).map((h, i) => <i key={i} className={i / 32 < part ? 'on' : ''} style={{ height: 4 + h * 32 }} />)}</button>
      {button(slow, 'ic_snail', t('video.hint.slow.down'))}</div>);
}

/** The mouth moves while the native speaker talks. */
function Mouth({ text }: { text: string }) {
  const ref = useRef<HTMLVideoElement>(null), key = usePlaying(), [normal, slow] = speakerKeys(text), on = key === normal || key === slow;
  useEffect(() => { const v = ref.current; if (!v) return; if (on) { v.playbackRate = key === slow ? SNAIL : 1; v.play().catch(() => undefined); } else { v.pause(); v.currentTime = 0; } }, [on, key, slow]);
  return <video ref={ref} src={contentUrl('video/video_mouth.mp4')} muted loop playsInline preload="auto" aria-hidden />;
}

// ------------------------------------------------------------------ the sounds of a phrase
function Details({ result, text, elements, onClose }: { result: ProcessedScore; text: string; elements: TranscriptionElementInfo[]; onClose: () => void }) {
  const parts = useMemo(() => partsOf(text, result, elements), [text, result, elements]), [at, setAt] = useState(0), [n, setN] = useState(0);
  const { data: known } = useLoad(() => backend.words.sentenceToWords(text), [text]);
  const row = useRef<HTMLDivElement>(null), touch = useRef<number | null>(null), closed = useRef(onClose); closed.current = onClose;
  const part = parts[at]!, sound = part.sounds[Math.min(n, part.sounds.length - 1)], last = at === parts.length - 1;
  const go = (i: number) => { if (!parts[i]) return; stopPlaying(); setAt(i); setN(0); };
  const goRef = useRef(go); goRef.current = go;
  const at_ = useRef(at); at_.current = at;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (document.querySelector('.sheet-back')) return; if (e.key === 'Escape') closed.current(); else if (e.key === 'ArrowRight') goRef.current(at_.current + 1); else if (e.key === 'ArrowLeft') goRef.current(at_.current - 1); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); stopPlaying(); };
  }, []);
  useEffect(() => { row.current?.children[n]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }, [n, at]);
  const colored = (p: Part) => <Marked text={p.transcription} spans={p.sounds.filter((x) => x.color).map((x) => ({ start: x.start - p.start, end: x.end - p.start, className: x.color }))} />;
  const card = (i: number) => {
    const p = parts[i];
    if (!p) return <i key={i} />;
    if (i !== at) return <button key={i} className="card word-of side" aria-label={p.word} onClick={() => go(i)}><h2>{p.word}</h2><span className="ipa">{colored(p)}</span></button>;
    return (
      <div key={i} className="card word-of"><span className="add">{(parts.length === 1 ? known?.some((x) => x.entry) : known?.[i]?.entry) && <AddWordsButton text={p.word} quick={parts.length > 1} size={28} />}</span>
        <h2>{p.word}</h2><span className="ipa">{colored(p)}</span><SayButton text={p.word} size={32} /></div>);
  };
  return (
    <Page fill back={onClose} title={t('screen.pronunciation.score.title')}>
      <Segments total={parts.length} done={at + 1} />
      <p className="phrase words of">{parts.map((p, i) => <button key={i} className={i === at ? 'on' : ''} onClick={() => go(i)}>{p.word}</button>)}</p>
      <div className="trio" onTouchStart={(e) => { touch.current = e.touches[0]!.clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0]!.clientX - (touch.current ?? 0); if (Math.abs(d) > 40) go(at + (d < 0 ? 1 : -1)); }}>{[at - 1, at, at + 1].map(card)}</div>
      <div className="sounds" ref={row}>{part.sounds.map((x, i) => <button key={i} className={x.color} aria-pressed={x === sound} onClick={() => { stopPlaying(); setN(i); }}>{x.symb}</button>)}</div>
      {sound && <div className="example-of" key={`${at} ${n}`}><b className={`ipa ${sound.color}`}>{sound.symb}</b><span className="grow">{sound.example ?? part.word}</span><SayButton text={sound.example ?? part.word} size={32} /></div>}
      <div className="bottom"><button className="btn block" onClick={() => (last ? onClose() : go(at + 1))}>{t(last ? 'screen.practice.modal.exit.button.close' : 'screen.practice.guide.control.next')}</button></div>
    </Page>);
}
