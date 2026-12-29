/** The building blocks of the screens. */
import { resolveMedia } from '@lolaspeak/platform';
import { effect, onPlaying, play, playingKey, stopPlaying, voiceUrl } from '@lolaspeak/speech';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type DependencyList, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { backend } from './backend.ts';
import { t } from './i18n.ts';
import { ICONS } from './icons.generated.ts';

// ------------------------------------------------------------------ data
export type Loaded<T> = { data: T; error?: undefined } | { data?: undefined; error?: Error };
/** Loads data for a screen. `reload` loads it again and keeps the old data on the screen until then. */
export function useLoad<T>(load: () => Promise<T>, deps: DependencyList): { data: T | undefined; error: Error | undefined; reload: () => void; set: (v: T) => void } {
  const [state, setState] = useState<{ data?: T; error?: Error }>({});
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    load().then((data) => alive && setState({ data }), (e: unknown) => { console.error(e); if (alive) setState({ error: e instanceof Error ? e : new Error(String(e)) }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  return { data: state.data, error: state.error, reload: () => setN((x) => x + 1), set: (data) => setState({ data }) };
}
export function Loading({ error }: { error?: Error | undefined }) {
  if (error) return <div className="loading center col"><p>{t('web.speech.failed')}</p><p className="muted small">{error.message}</p></div>;
  return <div className="loading"><div className="spinner" /></div>;
}

/** The time a practice screen is open counts as practice ("Lord of Time"). */
export function usePracticeTime(): void {
  useEffect(() => {
    let seconds = 0;
    const save = () => { if (seconds) { const s = seconds; seconds = 0; backend.progress.addActivityTime(s).catch(console.error); } };
    const timer = setInterval(() => { if (!document.hidden) seconds++; if (seconds >= 30) save(); }, 1000);
    return () => { clearInterval(timer); save(); };
  }, []);
}

// ------------------------------------------------------------------ pictures
/** Pictures that Android has as bitmaps only. */
const line = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
const OWN: typeof ICONS = {
  flag: [24, 24, line('M5 21V4.6c3-1.7 5.500-1.200 8 0 2.100 1 4 1.100 6 .2v9c-2 .9-3.900.8-6-.2-2.500-1.200-5-1.700-8 0')],
  widget: [24, 24, line('M4 4h6.500v6.500H4zM17 4a3.200 3.200 0 1 1 0 6.500A3.200 3.200 0 0 1 17 4zM7.200 13.700a3.200 3.200 0 1 1 0 6.500 3.200 3.200 0 0 1 0-6.500zM17 14v6M14 17h6')],
  voice: [24, 24, line('M9 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 19.500c0-3 3-4.500 6.500-4.500s6.500 1.500 6.500 4.500zM16.500 5.500c1.600 1.600 1.600 4 0 5.600M19 3c3 3 3 7.600 0 10.600')],
  bulb: [24, 24, line('M9.500 17.500h5M10 20.500h4M8.200 14.500a6 6 0 1 1 7.600 0c-.8.6-1 1.500-1 3h-5.600c0-1.500-.2-2.400-1-3')],
  send: [24, 24, line('M12 20V4.500M5.500 11L12 4.500 18.500 11')],
  glasses: [24, 24, line('M2.500 14.500a3.700 3.700 0 1 0 7.400 0 3.700 3.700 0 1 0-7.400 0zM14.100 14.500a3.700 3.700 0 1 0 7.400 0 3.700 3.700 0 1 0-7.400 0zM9.900 13.800c1.200-1.100 3-1.100 4.200 0M2.800 13l2-6.500M21.200 13l-2-6.500') + '<circle cx="19.500" cy="4.200" r="2.700" fill="#ff2e53"/>'],
  wave: [24, 24, line('M4 10v4M8 7v10M12 4v16M16 8v8M20 10.500v3')],
  star: [24, 24, '<path d="M12 2.300l3 6.200 6.800.9-5 4.700 1.300 6.800L12 17.600l-6.100 3.300 1.300-6.800-5-4.700 6.800-.9z" fill="currentColor"/>'],
  check: [24, 24, line('M5.500 12.500l4.300 4.300 8.700-9.300')],
  sounds: [24, 24, line('M11.500 20.500h-5a3 3 0 0 1-3-3v-12a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6M9.460 8.300a3.100 3.100 0 1 1-.860 2.600h6.100M17.500 14.400a2.600 2.600 0 1 0 0 5.200 2.600 2.600 0 0 0 0-5.200zM19.400 18.900l2.100 2.100')],
  translate: [24, 24, line('M3.500 6h9.500M8.200 3.800V6M11 6c-.9 3.100-3 5.500-6.700 7.200M5.800 8.600c1 2 2.900 3.500 5.400 4.400M12.300 20.200l4.100-9.700 4.100 9.700M13.700 17h5.400')],
  pause: [24, 24, '<path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" fill="currentColor"/>'],
  bell: [24, 24, line('M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500a2.200 2.200 0 0 0 4 0')],
};
export function Icon({ name, size = 24, color, style }: { name: string; size?: number; color?: string; style?: CSSProperties }) {
  const icon = ICONS[name] ?? OWN[name];
  if (!icon) return null;
  return <svg aria-hidden width={size} height={size} viewBox={`0 0 ${icon[0]} ${icon[1]}`} style={{ color, flex: 'none', ...style }} dangerouslySetInnerHTML={{ __html: icon[2] }} />;
}
/** A picture of the content pack. Without a local file the icon stays. */
export function Pic({ src, icon = 'ic_ai_stars_white_24', size = 28, className = '', style }: { src: string | null | undefined; icon?: string; size?: number; className?: string; style?: CSSProperties }) {
  const url = resolveMedia(src);
  const [failed, setFailed] = useState<string | null>(null), [loaded, setLoaded] = useState<string | null>(null);
  return (
    <div className={`pic ${className}`} style={style}>
      {(!url || loaded !== url) && <Icon name={icon} size={size} />}
      {url && failed !== url && <img src={url} alt="" loading="lazy" decoding="async" onLoad={() => setLoaded(url)} onError={() => setFailed(url)} />}
    </div>
  );
}
/** `at`: it does not play, it moves to this part (0 to 1). */
export function Lottie({ name, loop = true, at, style, onDone }: { name: string; loop?: boolean; at?: number; style?: CSSProperties; onDone?: () => void }) {
  const ref = useRef<HTMLDivElement>(null), move = useRef<(to: number) => void>(() => {});
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    let alive = true, stop = () => {};
    void Promise.all([import('lottie-web/build/player/lottie_light'), backend.misc.getAssetJson(name)]).then(([m, animationData]) => {
      if (!alive || !ref.current || !animationData) return;
      for (const x of (animationData as { assets?: { u?: string; p?: string; e?: number }[] }).assets ?? []) if (x.p?.startsWith('data:')) { x.u = ''; x.e = 1; } // a picture in the file itself
      const a = m.default.loadAnimation({ container: ref.current, renderer: 'svg', loop: loop && at === undefined, autoplay: at === undefined, animationData });
      if (at !== undefined) { a.goToAndStop(at * (a.totalFrames - 1), true); a.setSpeed(5); move.current = (to) => a.playSegments([a.currentFrame, to * (a.totalFrames - 1)], true); }
      a.addEventListener('complete', () => done.current?.());
      stop = () => a.destroy();
    }).catch(console.error);
    return () => { alive = false; stop(); };
  }, [name, loop]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (at !== undefined) move.current(at); }, [at]);
  return <div ref={ref} style={style} aria-hidden />;
}

// ------------------------------------------------------------------ frame
/** Back to the page before this one. A page that was opened by its address has none: then it goes to `home`. */
export function useBack(home = '/'): () => void {
  const navigate = useNavigate();
  return useCallback(() => { if ((history.state as { idx?: number } | null)?.idx === 0) navigate(home, { replace: true }); else navigate(-1); }, [navigate, home]);
}
export function Page({ title, back, right, wide, fill, blue, children }: { title?: ReactNode; back?: boolean | (() => void); right?: ReactNode; wide?: boolean; fill?: boolean; /** The background of the first start and the tests. */ blue?: boolean; children: ReactNode }) {
  const before = useBack(), goBack = typeof back === 'function' ? back : before;
  return (
    <div className={`page${wide ? ' wide' : ''}${fill ? ' fill' : ''}${blue ? ' blue' : ''}`}>
      <header>
        {back && <button className="icon-btn" aria-label={t('common.back')} onClick={goBack}><Icon name="ic_arrow_back_white_24" /></button>}
        <h1>{title}</h1>{right}
      </header>
      <div className="body">{children}</div>
    </div>
  );
}
export function Section({ title, more, children }: { title: ReactNode; more?: ReactNode; children: ReactNode }) {
  return <section><div className="title"><h2>{title}</h2>{more}</div>{children}</section>;
}
/** A row that goes on beyond the edge. Fingers and touchpads move it, for the mouse there are arrows where it goes on. */
export function Row({ className = '', children, ...rest }: ComponentProps<'div'> & { 'data-at'?: number }) {
  const ref = useRef<HTMLDivElement>(null), [more, setMore] = useState({ left: false, right: false });
  const look = useCallback(() => {
    const e = ref.current; if (!e) return;
    const left = e.scrollLeft > 4, right = e.scrollLeft + e.clientWidth < e.scrollWidth - 4;
    setMore((x) => (x.left === left && x.right === right ? x : { left, right }));
  }, []);
  useEffect(() => { const o = new ResizeObserver(look); o.observe(ref.current!); return () => o.disconnect(); }, [look]);
  useEffect(look); // other cards
  const arrow = (side: 'left' | 'right', label: string) => more[side] && (
    <button className={`icon-btn ${side}`} tabIndex={-1} aria-label={label} onClick={() => ref.current!.scrollBy({ left: ref.current!.clientWidth * (side === 'left' ? -0.8 : 0.8), behavior: 'smooth' })}><Icon name="ic_chevron_right" style={side === 'left' ? { transform: 'scaleX(-1)' } : undefined} /></button>);
  return <div className={`rail${more.left ? ' more-left' : ''}${more.right ? ' more-right' : ''}`}><div {...rest} className={`scroll ${className}`} ref={ref} onScroll={look}>{children}</div>{arrow('left', t('common.back'))}{arrow('right', t('screen.practice.guide.control.next'))}</div>;
}
export function Bar({ value, color }: { value: number; color?: string }) {
  const percent = Math.max(0, Math.min(100, value * 100));
  return <div className="bar" role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%`, background: color }} /></div>;
}
/** `live`: the value changes with every frame, so the ring must not run after it. */
export function Ring({ value, size = 96, label, color = 'var(--brand)', live = false }: { value: number; size?: number; label?: ReactNode; color?: string; live?: boolean }) {
  const r = size / 2 - 5, c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ffffff1c" strokeWidth={7} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} style={live ? undefined : { transition: 'stroke-dashoffset .6s' }} />
      </svg>
      <b style={{ fontSize: size / 4 }}>{label ?? `${Math.round(value * 100)}%`}</b>
    </div>
  );
}
/** A ring with one piece for every step, around something. */
export function Dashes({ total, done, size = 40, children }: { total: number; done: number; size?: number; children?: ReactNode }) {
  const m = size / 2, r = m - 2.5, c = 2 * Math.PI * r, piece = c / Math.max(1, total);
  return (
    <span className="dashes" role="img" aria-label={`${done}/${total}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} fill="none">{Array.from({ length: total }, (_, i) => <circle key={i} cx={m} cy={m} r={r} stroke={i < done ? 'var(--yellow)' : '#ffffff4d'} strokeWidth={i < done ? 3 : 2} strokeDasharray={`${piece - 3} ${c}`} strokeDashoffset={-i * piece - 1.5} />)}</svg>{children}</span>
  );
}
/** The statue fills up with gold. */
export function Loscar({ value, height = 140 }: { value: number; height?: number }) {
  return <span className="loscar" style={{ height }}><img src="/img/loscar_black.webp" alt="" /><img src="/img/loscar_gold.webp" alt="" style={{ clipPath: `inset(${(1 - Math.min(1, value)) * 100}% 0 0)` }} /></span>;
}
/** A result that fills up with its sound: goes from 0 to 1, then comes `onEnd` or the sound of success. Without anything to fill (`on`) it is 1 at once. */
export function useFill(on = true, onEnd?: () => void, sound = 'filling_progress.mp3', ms = 1600): number {
  const [x, setX] = useState(on ? 0 : 1), end = useRef(onEnd); end.current = onEnd;
  useEffect(() => {
    if (!on) { end.current?.(); return; }
    const quiet = sound ? effect(sound) : () => {}, from = performance.now(); let frame = 0;
    const step = (now: number) => {
      const part = Math.min(1, (now - from) / ms);
      setX(1 - (1 - part) ** 2);
      if (part < 1) frame = requestAnimationFrame(step); else { quiet(); if (end.current) end.current(); else effect('success.mp3'); }
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); quiet(); };
  }, [on, sound]); // eslint-disable-line react-hooks/exhaustive-deps
  return x;
}
/** The result of a practice in a ring (RewardProgress). `from`: the result before this one. */
export function ScoreRing({ percent, from = 0, size = 160, label, sound, ms, onEnd }: { percent: number; from?: number; size?: number; label?: string; /** '' = without one. */ sound?: string; ms?: number; onEnd?: (() => void) | undefined }) {
  const shown = Math.round(from + (percent - from) * useFill(percent !== from, onEnd, sound, ms));
  return <Ring live value={shown / 100} size={size} color={scoreColor(percent)} label={<>{shown}%{label && <small>{label}</small>}</>} />;
}
/** One piece for every step of a practice. */
export function Segments({ total, done }: { total: number; done: number }) {
  return <div className="segments" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < done ? 'on' : ''} />)}</div>;
}
/** The profile in the header of the tabs. Wide windows have it in the menu on the left. */
export const ProfileLink = () => <Link to="/profile" className="icon-btn only-narrow" aria-label={t('screen.profile.header')}><Icon name="ic_profile" /></Link>;
export const scoreColor = (percent: number) => (percent >= 80 ? 'var(--green)' : percent >= 50 ? 'var(--yellow)' : 'var(--red)');
export const levelName = (level: string | null | undefined) => {
  switch (level) {
    case 'BEGINNER': return t('english.level.beginner');
    case 'INTERMEDIATE': return t('english.level.intermediate');
    case 'ADVANCED': return t('english.level.advanced');
    case 'GUIDED_SPEAKING': return t('content.kind.guided.speaking');
    default: return level ?? '';
  }
};

export function Sheet({ onClose, title, children }: { onClose: () => void; title?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); before?.focus?.(); };
  }, []);
  return (
    <div className="sheet-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet col" role="dialog" aria-modal tabIndex={-1} ref={ref} style={{ outline: 'none' }}>{title && <h2>{title}</h2>}{children}</div>
    </div>
  );
}
/** A question with two answers. */
export function Confirm({ title, text, yes, danger, onYes, onClose }: { title: ReactNode; text?: ReactNode; yes: string; danger?: boolean; onYes: () => void; onClose: () => void }) {
  return (
    <Sheet onClose={onClose} title={title}>{text && <p className="muted">{text}</p>}
      <button className={`btn block${danger ? ' danger' : ''}`} onClick={() => { onClose(); onYes(); }}>{yes}</button>
      <button className="btn second block" onClick={onClose}>{t('common.cancel')}</button></Sheet>
  );
}

let toastText: string | null = null, toastTimer = 0;
const toastListeners = new Set<() => void>();
export function toast(text: string): void {
  toastText = text; clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toastText = null; toastListeners.forEach((l) => l()); }, 3500);
  toastListeners.forEach((l) => l());
}
export function Toasts() {
  const text = useSyncExternalStore((l) => { toastListeners.add(l); return () => { toastListeners.delete(l); }; }, () => toastText);
  return text ? <div className="toast" role="status">{text}</div> : null;
}

// ------------------------------------------------------------------ sound
/** The snail buttons (NativeSpeakerPlayer). */
export const SNAIL = 0.5;
export const usePlaying = () => useSyncExternalStore(onPlaying, playingKey);
/** Speaks a text, or plays its recording when there is a local one. */
export function sayText(text: string, o: { audio?: string | null; voice?: string; slow?: boolean; key?: string } = {}): Promise<boolean> {
  return play(resolveMedia(o.audio) ?? voiceUrl(text, o.voice), { key: o.key ?? text, rate: o.slow ? SNAIL : 1 });
}
export function SayButton({ text, audio, voice, slow, size = 24, label }: { text: string; audio?: string | null; voice?: string; slow?: boolean; size?: number; label?: string }) {
  const key = `${slow ? 'slow' : 'say'}|${voice ?? ''}|${text}`;
  const on = usePlaying() === key;
  return (
    <button className="icon-btn" style={size > 32 ? { width: size + 20, height: size + 20 } : undefined} aria-label={label ?? t('screen.watch.header.play')} aria-pressed={on} onClick={(e) => { e.stopPropagation(); if (on) stopPlaying(); else void sayText(text, { audio, voice, slow, key }); }}>
      <Icon name={on ? 'ic_stop_intonation' : slow ? 'ic_snail' : 'ic_sound'} size={size} color={on ? 'var(--brand)' : undefined} />
    </button>
  );
}
/** Keeps the newest line of a conversation in view. */
export function useBottom(deps: unknown[], when = true): void {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!when) return; const f = requestAnimationFrame(() => scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })); return () => cancelAnimationFrame(f); }, [...deps, when]);
}
/** Sounds stop when the screen is left. */
export function useStopSound(): void { useEffect(() => stopPlaying, []); }

/** Colors parts of a text. Later spans win. */
export function Marked({ text, spans }: { text: string; spans: { start: number; end: number; className: string }[] }) {
  const classes: string[] = new Array<string>(text.length).fill('');
  for (const s of spans) for (let i = Math.max(0, s.start); i < s.end && i < text.length; i++) classes[i] = s.className;
  const out: ReactNode[] = [];
  for (let i = 0; i < text.length;) {
    let j = i + 1;
    while (j < text.length && classes[j] === classes[i]) j++;
    out.push(classes[i] ? <span key={i} className={classes[i]}>{text.slice(i, j)}</span> : text.slice(i, j));
    i = j;
  }
  return <>{out}</>;
}
