/**
 * The daily words widget: a small window with the word of the day that stays above the others. Port of DailyWordsWidget, which Android
 * puts on the home screen. In the browser it is a picture-in-picture window (a popup where there is none), on PC a window of its own.
 */
import type { Word } from '@lolaspeak/data';
import { platform } from '@lolaspeak/platform';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { backend } from './backend.ts';
import { t } from './i18n.ts';
import { settings, updateSettings } from './settings.ts';
import { Icon, Sheet, toast } from './ui.tsx';

interface Pip { requestWindow(size: { width: number; height: number }): Promise<Window> }
const pip = () => (window as { documentPictureInPicture?: Pip }).documentPictureInPicture;
const SIZE = { width: 320, height: 180 };

let current: Window | null = null, leaving = false;
const listeners = new Set<() => void>();
const change = (w: Window | null) => { current = w; for (const l of listeners) l(); };
addEventListener('pagehide', () => { leaving = true; current?.close(); });

/** Phones have no small windows. */
export const canWidget = () => platform.kind === 'desktop' || !!pip() || !matchMedia('(pointer: coarse)').matches;
export const widgetOpen = () => current !== null;

export async function openWidget(): Promise<void> {
  if (current) { current.focus(); return; }
  const w = await pip()?.requestWindow(SIZE).catch(() => null) ?? window.open('', 'lola-widget', `popup,width=${SIZE.width},height=${SIZE.height}`);
  if (!w) { toast(t('web.widget.blocked')); return; }
  for (const s of document.querySelectorAll<HTMLElement>('style, link[rel=stylesheet]')) {
    const copy = w.document.importNode(s, true);
    if (s instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = s.href;
    w.document.head.append(copy);
  }
  w.document.title = t('daily.words.widget.title');
  w.document.documentElement.lang = document.documentElement.lang;
  w.document.body.className = `widget${platform.kind === 'desktop' ? ' framed' : ''}`;
  w.addEventListener('pagehide', () => { if (current !== w) return; change(null); if (!leaving) updateSettings({ widget: false }); });
  updateSettings({ widget: true });
  change(w);
}

function Content({ w }: { w: Window }) {
  const { pathname } = useLocation(); // the progress changes with the pages
  const [data, setData] = useState<{ word: Word | null; streak: number; today: boolean } | null>(null), [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [word, p] = await Promise.all([backend.words.getWidgetWord(), backend.progress.getProfile()]);
      if (alive) setData({ word, streak: p.currentStreak, today: p.todayActive });
    };
    load().catch(console.error);
    const timer = setInterval(() => void load().catch(console.error), 300_000); // a new word at midnight
    return () => { alive = false; clearInterval(timer); };
  }, [pathname, n]);
  const go = (hash: string) => { location.hash = hash; platform.focus(); };
  const word = data?.word;
  return (
    <div className="widget-body">{platform.kind === 'desktop' && <button className="icon-btn close" aria-label={t('common.cancel')} onClick={() => w.close()}><Icon name="ic_close" size={14} /></button>}
      <div className="grow"><b>{word?.word ?? ' '}</b><p>{word?.meaning}</p></div>
      <div className="row between"><button className="icon-btn" aria-label={t('common.skip')} title={t('common.skip')} disabled={!word} onClick={async () => { await backend.words.saveSelectedWords([{ id: word!.id, skipped: true }]); setN(n + 1); }}><Icon name="ic_widget_skip" size={40} /></button>
        <button className="row" style={{ gap: 4 }} aria-label={`${t('achievements.streak.power.title')}: ${data?.streak ?? 0}`} onClick={() => go('#/journey')}><Icon name="ic_flame_40" size={32} style={{ filter: data?.today ? undefined : 'grayscale(1)' }} />{data?.streak ?? 0}</button>
        <button className="icon-btn" aria-label={t('screen.select.words.learn.button.title')} title={t('screen.select.words.learn.button.title')} disabled={!word} onClick={() => go(`#/words/learn?word=${word!.id}`)}><Icon name="ic_widget_practice" size={40} /></button></div></div>);
}
/** Draws the widget into its window. On PC it comes back with the program. */
export function WidgetHost() {
  const w = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => current);
  useEffect(() => { if (platform.kind === 'desktop' && settings().widget) void openWidget(); }, []);
  return w ? createPortal(<Content w={w} />, w.document.body) : null;
}
/** DailyWordsWidgetModal */
export function WidgetOffer({ onClose }: { onClose: () => void }) {
  return (
    <Sheet onClose={onClose}><div className="col center" style={{ alignItems: 'center' }}><Icon name="widget" size={40} color="var(--brand)" /><h2>{t('web.widget.offer')}</h2>
      <div className="widget preview" aria-hidden><div className="widget-body"><div className="grow"><b>{t('daily.words.widget.default.word')}</b><p>{t('daily.words.widget.default.translation')}</p></div>
        <div className="row between"><Icon name="ic_widget_skip" size={40} /><span className="row" style={{ gap: 4 }}><Icon name="ic_flame_40" size={32} />7</span><Icon name="ic_widget_practice" size={40} /></div></div></div></div>
      <button className="btn block" onClick={() => { void openWidget(); onClose(); }}>{t('common.add')}</button><button className="btn text block" onClick={onClose}>{t('common.no.thanks')}</button></Sheet>);
}
