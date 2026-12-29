/** 3, 2, 1 before a practice. Port of PracticeCounterComponent. */
import { contentUrl } from '@lolaspeak/platform';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { t } from './i18n.ts';
import { Icon } from './ui.tsx';

export function Counter({ title, subtitle, onDone, onClose }: { title?: string; subtitle?: string; onDone: () => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null), over = useRef(false);
  const end = useRef(() => {}); end.current = () => { if (!over.current) { over.current = true; onDone(); } };
  useEffect(() => {
    const v = video.current!, late = setTimeout(() => end.current(), 8000); // a film that does not start must not hold the practice
    v.volume = 0.4;
    v.play().catch(() => { v.muted = true; v.play().catch(() => end.current()); });
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); end.current(); } };
    addEventListener('keydown', key);
    return () => { clearTimeout(late); removeEventListener('keydown', key); };
  }, []);
  return createPortal(
    <div className="counter" role="dialog" aria-label={title ?? t('common.practice.begins')}><video ref={video} src={contentUrl('video/start_counter.mp4')} playsInline onEnded={() => end.current()} onError={() => end.current()} />
      <button className="icon-btn" aria-label={t('common.back')} onClick={onClose}><Icon name="ic_close" /></button>
      <div className="center"><h1>{title ?? t('common.practice.begins')}</h1>{subtitle && <p>{subtitle}</p>}</div>
      <button className="btn text" onClick={() => end.current()}>{t('common.skip')}</button></div>, document.body);
}
