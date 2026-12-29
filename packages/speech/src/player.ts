/** One sound at a time, as on Android: starting one stops the one before. */
const audio = typeof Audio === 'undefined' ? null! : new Audio();
let finish: ((completed: boolean) => void) | null = null;
let ticket = 0;
type Listener = (playing: string | null) => void;
const listeners = new Set<Listener>();
let current: string | null = null;
const tell = (key: string | null) => { current = key; for (const l of listeners) l(key); };

/** Calls `listener` with the key of the sound that is playing, or null. */
export function onPlaying(listener: Listener): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; }
export const playingKey = () => current;

export interface PlayOptions { key?: string; rate?: number; from?: number; to?: number; /** Where the sound is, and how long it is. */ onTime?: (seconds: number, length: number) => void }

/**
 * Plays a sound. Resolves to true at its end, and to false when it was stopped, replaced or could not be played.
 * `source` can be a promise (a voice that is being made): the sound counts as playing from the start.
 */
export async function play(source: string | null | Promise<string | null>, o: PlayOptions = {}): Promise<boolean> {
  stopPlaying();
  const mine = ++ticket;
  tell(o.key ?? 'sound');
  let url: string | null = null;
  try { url = await source; } catch (e) { console.error('The voice could not be made', e); }
  if (mine !== ticket) return false;
  if (!url) { tell(null); return false; }
  return new Promise<boolean>((resolve) => {
    let frame = 0;
    finish = (completed) => {
      finish = null; cancelAnimationFrame(frame);
      audio.onended = audio.onerror = audio.onpause = null;
      audio.pause();
      if (mine === ticket) tell(null);
      resolve(completed);
    };
    const tick = () => {
      o.onTime?.(audio.currentTime, audio.duration);
      if (o.to !== undefined && audio.currentTime >= o.to) { finish?.(true); return; }
      frame = requestAnimationFrame(tick);
    };
    audio.src = url;
    audio.preservesPitch = true;
    audio.playbackRate = o.rate ?? 1;
    if (o.from) audio.currentTime = o.from;
    audio.onended = () => finish?.(true);
    audio.onerror = () => finish?.(false);
    audio.play().then(() => { audio.onpause = () => { if (!audio.ended) finish?.(false); }; if (o.onTime || o.to !== undefined) tick(); }, () => finish?.(false));
  });
}
/** Changes how fast the sound of this moment is. */
export function setRate(rate: number): void { if (finish) audio.playbackRate = rate; }
export function stopPlaying(): void {
  ticket++;
  if (finish) { const f = finish; f(false); }
  if (current !== null) tell(null);
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) stopPlaying(); });

const effects = new Map<string, HTMLAudioElement>();
/** Short sounds of the app (public/sounds). They do not stop other sounds. The result ends this one. */
export function effect(name: string, volume = 1): () => void {
  let a = effects.get(name);
  if (!a) effects.set(name, (a = new Audio(`/sounds/${name}`)));
  a.currentTime = 0;
  a.volume = volume;
  a.play().catch(() => undefined);
  return () => a.pause();
}
