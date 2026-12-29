/** An episode after its practice, with the learner's own voice. */
import { readRecording, resolveMedia } from '@lolaspeak/platform';
import { heardWords, mixVoice } from '@lolaspeak/speech';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { t } from '../i18n.ts';
import { useSettings } from '../settings.ts';
import { Icon, Loading, Page, Pic, Ring, useLoad, usePracticeTime } from '../ui.tsx';
import { FilmSettings, Phrase } from './practice.tsx';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const MIXING = [0, 25, 50, 75, 100] as const;
/** The episode with the learner's voice, or with the one of the actor. Port of ReviewInteractor. */
export function ReviewPage() {
  const id = Number(useParams().id), saved = useSettings();
  usePracticeTime();
  const [part, setPart] = useState(0);
  const { data, error } = useLoad(async () => {
    const e = await backend.speak.getEpisode(id);
    const parts = (await Promise.all(e.segmentProgress.map(async (p) => {
      const wav = await readRecording(p.file), s = e.segments.find((x) => x.id === p.segmentId);
      return wav && s ? { wav: wav.buffer as ArrayBuffer, at: s.startTime / 1000 } : null;
    }))).filter((x) => x !== null);
    const mine = URL.createObjectURL(await mixVoice(resolveMedia(e.audio)!, parts, setPart));
    setPart(1); await new Promise((r) => setTimeout(r, 300));
    return { e, mine, own: parts.length > 0 };
  }, [id]);
  const ref = useRef<HTMLAudioElement>(null);
  const [voice, setVoice] = useState<'mine' | 'native'>('mine'), [time, setTime] = useState(0), [playing, setPlaying] = useState(false), [ended, setEnded] = useState(false), [open, setOpen] = useState(false);
  useEffect(() => () => { if (data) URL.revokeObjectURL(data.mine); }, [data]);
  useEffect(() => { ref.current?.play().catch(() => undefined); }, [data]);
  useEffect(() => { const hide = () => { if (document.hidden) ref.current?.pause(); }; document.addEventListener('visibilitychange', hide); return () => document.removeEventListener('visibilitychange', hide); }, []);
  const change = (v: 'mine' | 'native') => {
    const a = ref.current!, at = a.currentTime, on = !a.paused;
    setVoice(v); a.src = v === 'mine' ? data!.mine : resolveMedia(data!.e.nativeAudio) ?? '';
    a.currentTime = at; if (on) void a.play();
  };
  if (!data) return <Page back title={t('screen.practice.review.title')}>{error ? <Loading error={error} /> : <div className="col center" style={{ alignItems: 'center', padding: '80px 0', gap: 24 }}><Ring value={part} size={120} /><p className="muted" role="status">{t(`screen.practice.review.processing.label.${MIXING[Math.floor(part * 4)]!}`)}</p></div>}</Page>;
  const { e } = data, line = e.segments.find((s) => time * 1000 >= s.startTime && time * 1000 <= s.endTime + 300);
  const said = line && e.segmentProgress.find((p) => p.segmentId === line.id);
  const seek = (to: number) => { const a = ref.current!; a.currentTime = Math.max(0, Math.min(to, a.duration || 0)); setTime(a.currentTime); setEnded(false); void a.play(); };
  const toggle = () => { if (playing) ref.current!.pause(); else { setEnded(false); void ref.current!.play(); } };
  return (
    <Page fill back title={e.name} right={<button className="icon-btn" aria-label={t('screen.setting.title')} title={t('screen.setting.title')} onClick={() => { ref.current?.pause(); setOpen(true); }}><Icon name="ic_setting" size={36} /></button>}>
      <audio ref={ref} src={data.mine} onTimeUpdate={(x) => setTime(x.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setEnded(true)} />
      <div className="stage"><Pic src={e.cover} icon="ic_journey_episode_32" size={56} />
        <button className="touch" aria-label={t(playing ? 'web.pause' : 'screen.watch.header.play')} onClick={toggle}>{!playing && (ended ? <span className="col center" style={{ alignItems: 'center' }}><Icon name="ic_rewind_backward" size={36} />{t('screen.practice.review.modal.exit.button.repeat')}</span> : <Icon name="ic_play_48" size={72} />)}</button>
        {line?.text && !ended && (line.recognition || saved.subtitles) && <div className="subs"><span>{line.recognition ? <Phrase text={line.text} heard={said && voice === 'mine' ? heardWords(said.recognizedText, line.text) : null} /> : line.text}</span>{saved.translations && line.translation && <p>{line.translation}</p>}</div>}</div>
      <div className="col" style={{ margin: 'auto 0', gap: 20 }}>
        <div className="row"><button className="icon-btn" aria-label="-10 s" onClick={() => seek(time - 10)}><Icon name="ic_rewind_backward" size={36} /></button>
          <input type="range" className="grow" min={0} max={e.duration} step={0.1} value={time} aria-label={t('screen.practice.review.title')} style={{ accentColor: 'var(--brand)' }} onChange={(x) => seek(Number(x.target.value))} />
          <button className="icon-btn" aria-label="+10 s" onClick={() => seek(time + 10)}><Icon name="ic_rewind_forward" size={36} /></button></div>
        <div className="row between small muted" style={{ marginTop: -14, padding: '0 56px' }}><span>{clock(time)}</span><span>{clock(e.duration)}</span></div>
        <div className="switcher" style={{ width: '100%' }}><button className={voice === 'mine' ? 'on' : ''} aria-pressed={voice === 'mine'} onClick={() => change('mine')}>{t('screen.practice.review.voice.my')}</button><button className={voice === 'native' ? 'on' : ''} aria-pressed={voice === 'native'} onClick={() => change('native')}>{t('screen.practice.review.voice.actor')}</button></div>
        {!data.own && <p className="muted center small">{t('web.empty')}</p>}
      </div>
      {open && <FilmSettings e={e} line={line} onClose={() => setOpen(false)} />}
    </Page>);
}
