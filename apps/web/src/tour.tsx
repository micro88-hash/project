/** First-use hints: a dark page with a hole around the thing that is explained, one hint after the other. Port of ModalTextTooltip. Every chain is shown once. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { settings, updateSettings } from './settings.ts';

export interface Hint { /** A CSS selector. A hint without its element is left out. */ at: string; text: string }

/** `onStart`: something that runs waits for the reader. `onEnd`: after the last hint. */
export function Tour({ id, hints, when = true, onStart, onEnd }: { id: string; hints: Hint[]; when?: boolean; onStart?: () => void; onEnd?: () => void }) {
  const [n, setN] = useState(-1), [box, setBox] = useState<DOMRect | null>(null);
  const list = useRef(hints), start = useRef(onStart), end = useRef(onEnd); list.current = hints; start.current = onStart; end.current = onEnd;
  useEffect(() => {
    if (!when || settings().hints.includes(id)) return;
    const timer = setInterval(() => { // other windows first
      if (document.querySelector('.sheet-back, .counter, .tour')) return;
      clearInterval(timer); updateSettings({ hints: [...settings().hints, id] }); start.current?.(); setN(0);
    }, 400);
    return () => clearInterval(timer);
  }, [id, when]);
  const hint = n >= 0 ? list.current[n] : undefined, over = n > 0 && !hint;
  useEffect(() => { if (over) end.current?.(); }, [over]);
  useEffect(() => {
    if (!hint) return;
    let frame = 0; const until = performance.now() + 1500;
    document.querySelector(hint.at)?.scrollIntoView({ block: 'center' });
    const look = () => {
      const r = document.querySelector(hint.at)?.getBoundingClientRect();
      if (r && r.width) setBox((b) => (b && b.x === r.x && b.y === r.y && b.width === r.width && b.height === r.height ? b : r));
      else if (performance.now() > until) { setN((x) => x + 1); return; }
      frame = requestAnimationFrame(look);
    };
    look();
    const key = (e: KeyboardEvent) => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); setBox(null); setN((x) => x + 1); } };
    addEventListener('keydown', key);
    return () => { cancelAnimationFrame(frame); removeEventListener('keydown', key); };
  }, [hint?.at, n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hint || !box) return null;
  const above = box.top > innerHeight / 2, width = Math.min(300, innerWidth - 32);
  const middle = Math.max(16 + width / 2, Math.min(innerWidth - 16 - width / 2, box.left + box.width / 2));
  const press = (e: React.MouseEvent) => {
    const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom, target = document.querySelector<HTMLElement>(hint.at);
    setBox(null); setN(n + 1);
    if (inside) target?.click(); // the thing itself works
  };
  return createPortal(
    <div className="tour" role="dialog" aria-modal aria-label={hint.text} onClick={press}>
      <i style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12 }} />
      <p style={{ left: middle, width: 'max-content', maxWidth: width, ...(above ? { bottom: innerHeight - box.top + 20 } : { top: box.bottom + 20 }) }}>{hint.text}</p>
      <b style={{ left: Math.max(24, Math.min(innerWidth - 24, box.left + box.width / 2)), ...(above ? { top: box.top - 27 } : { top: box.bottom + 13 }) }} /></div>, document.body);
}
