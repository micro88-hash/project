/** Recording the learner, for every screen where one speaks. */
import { effect, MicrophoneError, play, startRecording, stopPlaying, toWav, type Recording, type RecordingOptions } from '@lolaspeak/speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from './i18n.ts';
import { Icon, toast, usePlaying } from './ui.tsx';

/** `starting`: the microphone was asked for, but it does not record yet. */
export type SpeakState = 'idle' | 'starting' | 'recording' | 'checking';

/**
 * `check` gets the recording. While it works the state is "checking"; when it fails the learner is told and can try again.
 */
export function useSpeaking(check: (pcm: Float32Array) => Promise<void>) {
  const [state, setState] = useState<SpeakState>('idle');
  const [level, setLevel] = useState(0);
  const recording = useRef<Recording | null>(null);
  const alive = useRef(true);
  const busy = useRef(false);
  const run = useRef(check); run.current = check;
  useEffect(() => { alive.current = true; return () => { alive.current = false; recording.current?.cancel(); }; }, []);

  const start = useCallback(async (options: RecordingOptions = {}) => {
    if (busy.current) return;
    busy.current = true;
    stopPlaying();
    setState('starting');
    let open = false;
    try {
      const r = await startRecording({ ...options, onLevel: (l, s) => { if (alive.current) { if (!open) { open = true; setState('recording'); } setLevel(l); } options.onLevel?.(l, s); } });
      recording.current = r;
      if (!alive.current) { r.cancel(); return; }
      const pcm = await r.result;
      setLevel(0);
      if (!pcm || !alive.current) return;
      if (pcm.length < 4800) { toast(t('web.nothing_heard')); return; } // under 0.3 s: a double press
      setState('checking');
      await run.current(pcm);
    } catch (e) {
      console.error(e);
      if (alive.current) toast(e instanceof MicrophoneError ? t(e.denied ? 'web.mic.denied' : 'web.mic.failed') : t('web.speech.failed'));
    } finally {
      recording.current = null; busy.current = false;
      if (alive.current) setState('idle');
    }
  }, []);
  const stop = useCallback(() => recording.current?.stop(), []);
  const cancel = useCallback(() => recording.current?.cancel(), []);
  return { state, level, start, stop, cancel };
}

export interface MicProps {
  speaking: ReturnType<typeof useSpeaking>; options?: RecordingOptions | (() => RecordingOptions); disabled?: boolean; label?: string;
  /** The recording ends after this time: a ring shows how much of it is over. */ ms?: number;
  /** There is a result already: this would be another try. */ redo?: boolean;
}
export function Mic({ speaking, options, disabled, label, ms, redo }: MicProps) {
  const { state, level, start, stop } = speaking, held = useRef(false);
  const on = state === 'recording', busy = state === 'checking' || state === 'starting';
  const begin = () => void start(typeof options === 'function' ? options() : options);
  /** It also records for as long as it is held down. Port of LongTapAndReleaseListener. */
  const press = (e: React.PointerEvent) => {
    held.current = false;
    if (on || busy || disabled || e.button) return;
    const timer = setTimeout(() => { held.current = true; begin(); }, 200);
    const up = () => {
      clearTimeout(timer); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (held.current) { stop(); setTimeout(() => { held.current = false; }); } // the click that comes with it does not count
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  return (
    <div className="center">
      <button className={`mic${on ? ' on' : busy ? ' busy' : redo ? ' redo' : ''}`} disabled={disabled || busy} aria-label={on ? t('web.recording') : redo ? t('common.try.again') : t('screen.pronunciation.tooltips.mic.tooltip')}
        onPointerDown={press} onContextMenu={(e) => e.preventDefault()} onClick={() => { if (held.current) held.current = false; else if (on) stop(); else begin(); }}>
        {on && ms && <svg className="time-left" viewBox="0 0 108 108" aria-hidden><circle cx={54} cy={54} r={52} /><circle cx={54} cy={54} r={52} pathLength={100} style={{ '--ms': `${ms}ms` } as React.CSSProperties} /></svg>}
        {on && <span className="halo" style={{ transform: `scale(${1.05 + Math.min(1, level * 2.5) * 0.7})` }} />}
        {busy ? <span className="spinner" /> : <Icon name={on ? 'ic_stop' : redo ? 'ic_arrow_undo_black' : 'ic_mic_40_white'} size={on ? 26 : redo ? 32 : 40} color={on ? '#fff' : '#111'} />}
      </button>
      <p className="muted small" style={{ marginTop: 10, minHeight: 20 }}>{on ? t('web.recording') : state === 'checking' ? t('web.checking') : state === 'starting' ? '\u00a0' : label ?? t(redo ? 'common.try.again' : 'screen.pronunciation.tooltips.mic.tooltip')}</p>
    </div>
  );
}
/** The microphone. When there is something said: say it again, hear it, send it. Port of ChatAnswerComponent. */
export function Answer({ said, again, onCancel, onSend, ...mic }: MicProps & { said: Float32Array | null; /** "Try Again" beside the microphone. */ again?: boolean; onCancel: () => void; onSend: () => void }) {
  if (!said || mic.speaking.state !== 'idle') return <div className="answer"><Mic {...mic} />{again && mic.speaking.state === 'idle' && <span className="again" role="status">{t('common.try.again')}</span>}</div>;
  return (
    <div className="answer"><OwnVoice pcm={said} className="round" />
      <button className="mic" aria-label={t('common.try.again')} title={t('common.try.again')} onClick={onCancel}><Icon name="ic_arrow_undo_black" size={32} /></button>
      <button className="round send" autoFocus aria-label={t('common.send')} title={t('common.send')} onClick={onSend}><Icon name="send" size={28} /></button></div>);
}
export const cheer = () => effect('pronunciation_success.wav', 0.2);
export const oops = () => effect('mistake_sound.wav', 0.4);

let picture: Promise<Blob> | undefined;
/** Said right: the flame at the edge and its sound. */
export function flame(): void {
  effect('fire_sound.mp3');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  void (picture ??= fetch('/img/fire_animation.gif').then((r) => r.blob())).then((b) => {
    const url = URL.createObjectURL(b), img = new Image(); // with an address of its own it starts at its first picture
    img.src = url; img.alt = ''; img.className = 'flame'; document.body.append(img);
    setTimeout(() => { img.remove(); URL.revokeObjectURL(url); }, 1100);
  }).catch((e: unknown) => { picture = undefined; console.error(e); });
}

/** Plays what the learner has just said. */
export function OwnVoice({ pcm, className = '' }: { pcm: Float32Array; className?: string }) {
  const [url, setUrl] = useState<string | null>(null), on = usePlaying() === 'mine';
  useEffect(() => {
    let made = '', open = true;
    void toWav(pcm).then((b) => { if (open) setUrl(made = URL.createObjectURL(new Blob([b as BlobPart], { type: 'audio/wav' }))); });
    return () => { open = false; if (made) URL.revokeObjectURL(made); };
  }, [pcm]);
  return url && <button className={`icon-btn ${className}`} aria-pressed={on} aria-label={t('screen.pronunciation.tooltips.listen.record.tooltip')} title={t('screen.pronunciation.tooltips.listen.record.tooltip')}
    onClick={() => (on ? stopPlaying() : void play(url, { key: 'mine' }))}><Icon name={on ? 'ic_stop_intonation' : 'voice'} size={28} /></button>;
}

/** Asks for the microphone before a practice starts, not in the middle of it. False: there is none, or the learner said no. */
export async function askMicrophone(): Promise<boolean> {
  try {
    const state = await navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((p) => p.state, () => 'prompt');
    if (state !== 'prompt') return state === 'granted';
    (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((x) => x.stop());
    return true;
  } catch { return false; }
}
