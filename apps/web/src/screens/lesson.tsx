/** Tips and watch lessons. Port of TipsInteractor. Their videos are not in the content pack, so the voice of the app reads the lines. */
import type { Segment } from '@lolaspeak/data';
import { heardWords, play, stopPlaying, transcribe, voiceUrl, warmUp } from '@lolaspeak/speech';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { t, type TextKey } from '../i18n.ts';
import { phraseTimeout, useSettings } from '../settings.ts';
import { askMicrophone, flame, useSpeaking } from '../speaking.tsx';
import { Tour } from '../tour.tsx';
import { Bar, Icon, Loading, Page, Pic, SayButton, sayText, Segments, useLoad, usePracticeTime, useStopSound } from '../ui.tsx';
import { AddWordsButton } from './collections.tsx';
import { useJourneyItem } from './journey.tsx';
import { FilmSettings, Phrase } from './practice.tsx';

interface Piece { id: number; name: string; completed?: boolean; segments: Segment[] }
type Stage = 'waiting' | 'playing' | 'paused' | 'ready' | 'result';
/** In the order of the button. */
const SPEEDS: { rate: number; text: TextKey }[] = [{ rate: 1, text: 'playback.speed.1x' }, { rate: 0.75, text: 'playback.speed.0.75x' }, { rate: 1.25, text: 'playback.speed.1.25x' }];
const PAUSE = 250;

/** The words light up while they are read. The voice has no times for them: long words count for more. */
function Read({ text, share }: { text: string; share: number }) {
  const words = text.split(/\s+/).filter(Boolean), all = words.reduce((n, w) => n + w.length + 1, 0);
  let before = 0;
  return <span className="reading">{words.map((w, i) => { const on = before / all <= share; before += w.length + 1; return <span key={i} className={on ? 'on' : ''}>{w} </span>; })}</span>;
}

function Lesson({ pieces, cover, icon, where, onDone, onEnd }: { pieces: Piece[]; cover: string | null | undefined; icon: string; where: string; onDone?: (piece: Piece) => Promise<unknown>; onEnd: () => void }) {
  usePracticeTime(); useStopSound();
  const saved = useSettings(), texts = useMemo(() => pieces.map((p) => p.segments.filter((s) => s.text.trim())), [pieces]);
  const [at, setAt] = useState(() => ({ piece: Math.max(0, pieces.findIndex((p) => p.completed === false)), line: 0 }));
  const [stage, setStage] = useState<Stage>('waiting'), [share, setShare] = useState(0), [speed, setSpeed] = useState(0), [heard, setHeard] = useState<boolean[] | null>(null);
  const [open, setOpen] = useState(false), [done, setDone] = useState<ReadonlySet<number>>(() => new Set(pieces.filter((p) => p.completed).map((p) => p.id)));
  const goesOn = useRef(false), timer = useRef(0), rate = SPEEDS[speed]!.rate;
  const piece = pieces[at.piece]!, lines = texts[at.piece]!, line = lines[at.line], waits = stage === 'ready', repeats = texts.some((x) => x.some((s) => s.recognition));

  useEffect(() => {
    let alive = true;
    if (repeats) void warmUp.speech().catch(console.error);
    // the question for the microphone comes before the lesson. Without one the line to repeat can be skipped
    void (repeats ? askMicrophone() : Promise.resolve(true)).then(() => { if (alive) setStage('playing'); });
    return () => { alive = false; clearTimeout(timer.current); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const show = (p: number, l: number) => { clearTimeout(timer.current); setHeard(null); setShare(0); setAt({ piece: p, line: l }); setStage('playing'); };
  const next = () => {
    if (at.line < lines.length - 1) { show(at.piece, at.line + 1); return; }
    setDone((x) => new Set(x).add(piece.id));
    const kept = onDone?.(piece) ?? Promise.resolve();
    if (at.piece < pieces.length - 1) show(at.piece + 1, 0); else { setStage('paused'); void kept.finally(onEnd); }
  };
  const back = () => {
    if (at.line > 0) show(at.piece, at.line - 1); else if (at.piece > 0) show(at.piece - 1, texts[at.piece - 1]!.length - 1); else show(0, 0);
  };
  const nextRef = useRef(next); nextRef.current = next;

  useEffect(() => {
    if (stage !== 'playing' || !line) return;
    if (line.recognition) { setStage('ready'); return; }
    let mine = true;
    const after = lines[at.line + 1];
    if (after) void voiceUrl(line.text).then(() => { if (mine) void voiceUrl(after.text); }, () => undefined); // no silence before it
    void play(voiceUrl(line.text), { key: 'lesson', rate, onTime: (now, all) => { if (mine) setShare(all ? now / all : 0); } }).then((end) => {
      if (!mine) return;
      if (end) { setShare(1); timer.current = window.setTimeout(() => { if (mine) nextRef.current(); }, PAUSE); } else setStage('paused');
    });
    return () => { mine = false; clearTimeout(timer.current); stopPlaying(); };
  }, [stage, at, rate]); // eslint-disable-line react-hooks/exhaustive-deps

  const speaking = useSpeaking(async (pcm) => {
    const words = heardWords(await transcribe(pcm), line!.text), all = words.length > 0 && words.every(Boolean);
    setHeard(words); setStage('result');
    if (all) flame();
    timer.current = window.setTimeout(() => { if (!document.hidden) nextRef.current(); }, all ? 900 : 2500);
  });
  const pause = () => { goesOn.current = stage === 'playing'; if (stage === 'playing') setStage('paused'); };
  const goOn = () => { if (goesOn.current) { goesOn.current = false; setStage('playing'); } };
  const toggle = () => { if (stage === 'playing') setStage('paused'); else if (stage === 'paused') { setShare(0); setStage('playing'); } };
  const speak = () => { if (speaking.state === 'recording') speaking.stop(); else { stopPlaying(); setHeard(null); void speaking.start({ maxMs: phraseTimeout(line!.text), endOfSpeechMs: 2000 }); } };
  const forward = () => { speaking.cancel(); stopPlaying(); next(); };

  const mine = line?.recognition === true, on = speaking.state === 'recording', busy = stage === 'waiting' || speaking.state === 'starting' || speaking.state === 'checking', runs = stage === 'playing';
  const heart = <span className="heart">{line && <AddWordsButton text={line.text} onOpen={pause} onClose={goOn} />}</span>;
  return (
    <Page fill back={onEnd} title={piece.name} right={<button className="icon-btn gear" aria-label={t('screen.setting.title')} title={t('screen.setting.title')} onClick={() => { pause(); setOpen(true); }}><Icon name="ic_setting" size={36} /></button>}>
      {pieces.length > 1 && <Segments total={pieces.length} done={at.piece + 1} />}
      <div className={`stage${mine ? ' mine' : ''}`} style={{ marginTop: pieces.length > 1 ? 12 : 0 }}><Pic src={cover} icon={icon} size={72} />
        <button className="touch" aria-label={t(runs ? 'web.pause' : 'screen.watch.header.play')} onClick={toggle}>{stage === 'paused' && <Icon name="ic_play_48" size={72} />}</button>
        {line && !mine && saved.subtitles && <div className="subs"><span>{heart}<Read text={line.text} share={share} /></span>{saved.translations && line.translation && <p>{line.translation}</p>}</div>}
      </div>
      <div style={{ margin: '10px 0' }}><Bar value={(at.line + (mine ? 0 : share)) / Math.max(1, lines.length)} color="var(--episodes)" /></div>
      <div className="col center my-line">{mine && <div className="row middle">{waits && !on && heart}
        <p className="phrase"><Phrase text={line.text} heard={heard} {...(waits && !on && !busy ? { onWord: (w: string) => void sayText(w) } : {})} /></p>{waits && !on && <SayButton text={line.text} size={26} />}</div>}
        {pieces.length > 1 && !mine && <div className="chips">{pieces.map((p, i) => <button key={p.id} className="chip" aria-pressed={i === at.piece} onClick={() => show(i, 0)}>{done.has(p.id) && <Icon name="check" size={16} color="var(--green)" />}{p.name}</button>)}</div>}</div>
      <div className="bottom center">
        {stage === 'result' ? <div className="row"><button className="btn second grow" onClick={() => { clearTimeout(timer.current); setHeard(null); setStage('ready'); }}>{t('common.try.again')}</button><button className="btn grow" onClick={forward}>{t('screen.practice.guide.control.next')}</button></div>
          : <div className="deck">
            <button className="icon-btn" disabled={busy || on} aria-label={t('web.line.before')} title={t('web.line.before')} onClick={back}><Icon name="ic_rewind_arr_back" size={44} /></button><i />
            {mine || busy ? <button className={`mic${on ? ' on' : busy ? ' busy' : ''}`} disabled={busy} aria-label={on ? t('web.recording') : t('screen.pronunciation.tooltips.mic.tooltip')} onClick={speak}>
              {on && <span className="halo" style={{ transform: `scale(${1.05 + Math.min(1, speaking.level * 2.5) * 0.7})` }} />}{busy ? <span className="spinner" /> : <Icon name={on ? 'ic_stop' : 'ic_mic_40_white'} size={on ? 26 : 40} color={on ? '#fff' : '#111'} />}</button>
              : <button className="mic quiet" aria-label={t(runs ? 'web.pause' : 'screen.watch.header.play')} onClick={toggle}><Icon name={runs ? 'pause' : 'ic_play_48'} size={36} /></button>}
            <button className="icon-btn speed text" disabled={busy || on} aria-label={t('video.hint.slow.down')} title={t('video.hint.slow.down')} onClick={() => setSpeed((speed + 1) % SPEEDS.length)}>{t(SPEEDS[speed]!.text)}</button>
            <button className="icon-btn" disabled={busy || on} aria-label={t(waits ? 'common.skip' : 'web.line.next')} title={t(waits ? 'common.skip' : 'web.line.next')} onClick={forward}><Icon name="ic_rewind_arr_back" size={44} style={{ transform: 'scaleX(-1)' }} /></button></div>}
      </div>
      <details className="transcript"><summary>{t('web.tips.read')}</summary><p className="muted small">{t('web.video.text')}</p>
        <div className="list">{lines.map((s, i) => <button key={s.id} className="item" aria-current={i === at.line} onClick={() => { speaking.cancel(); show(at.piece, i); }}><span className="grow">{s.text}{s.translation && <><br /><span className="muted small">{s.translation}</span></>}</span>{s.recognition && <Icon name="ic_mic_30" size={22} />}</button>)}</div></details>
      <Tour id="tips-slow-down" when={runs && at.line >= 3 && rate === 1} hints={[{ at: '.deck .speed', text: t('video.hint.slow.down') }]} onStart={pause} onEnd={goOn} />
      {open && <FilmSettings e={{ name: piece.name, segments: piece.segments }} line={line} where={where} onClose={() => { setOpen(false); goOn(); }} />}
    </Page>);
}

/** The end of a lesson: back to where it was opened. */
export function TipsPage() {
  const id = Number(useParams().id), { leave } = useJourneyItem(`/episode/${id}`);
  const { data, error } = useLoad(() => backend.speak.getEpisodeTips(id), [id]);
  if (!data?.tips.length) return <Page back={leave} title={t('content.kind.tips')}>{data ? <p className="muted">{t('web.empty')}</p> : <Loading error={error} />}</Page>;
  return <Lesson pieces={data.tips} cover={data.cover} icon="ic_tips_icon" where="tip" onDone={(p) => backend.speak.saveTipProgress(p.id)} onEnd={leave} />;
}
export function WatchPage() {
  const id = Number(useParams().id), { leave } = useJourneyItem();
  const { data, error } = useLoad(() => backend.misc.getWatchLesson(id), [id]);
  if (!data?.segments.length) return <Page back={leave} title={data?.name ?? t('content.kind.watch')}>{data === undefined ? <Loading error={error} /> : <p className="muted">{t('web.empty')}</p>}</Page>;
  return <Lesson pieces={[data]} cover={data.cover} icon="ic_journey_video_32" where="watch" onEnd={leave} />;
}
