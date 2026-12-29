/** Awards: the window of a new one, the big picture of one, and what is shown after a practice. Ports AchievementComponent and AwardProgressComponent. */
import type { AchievementItem, StreakDay } from '@lolaspeak/data';
import { platform } from '@lolaspeak/platform';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAccount } from '../account.ts';
import { backend } from '../backend.ts';
import { t } from '../i18n.ts';
import { useServer } from '../server.ts';
import { settings, updateSettings } from '../settings.ts';
import { Bar, Icon, Pic, Sheet, toast } from '../ui.tsx';
import { WidgetOffer } from '../widget.tsx';
import { after } from '../after.ts';
import { RateSheet } from './rate.tsx';

const RESULTS = {
  PRONUNCIATION_GURU: ['achievements.pronunciation.guru.title', 'achievements.pronunciation.guru.result', 'common.plural.phrases'], LORD_OF_TIME: ['achievements.lord.of.time.title', 'achievements.lord.of.time.result', 'common.plural.minutes'],
  SPEAKING_MASTER: ['achievements.speaking.master.title', 'achievements.speaking.master.result', 'common.plural.unique.words'], STREAKS_POWER: ['achievements.streak.power.title', 'achievements.streak.power.result', 'common.plural.days'],
  UNSPEAKABLE: ['achievements.word.wizard.title', null, 'common.plural.words.learned'],
} as const;
export const achievementTitle = (a: AchievementItem) => t(RESULTS[a.type][0]);
/** "25 phrases pronounced perfectly", or with progress "12/25 phrases ...". */
export function achievementResult(a: AchievementItem, progress = false): string {
  const [, text, plural] = RESULTS[a.type], amount = t(plural, a.amount).replace(String(a.amount), progress ? `${Math.min(a.progress, a.amount)}/${a.amount}` : String(a.amount));
  return text ? t(text, amount) : amount;
}

/** "Save Progress". Null when the account does it by itself. Without one: the page to sign in, or the backup file on a site without a server. */
function useSave(): (() => Promise<void> | void) | null {
  const navigate = useNavigate(), server = useServer(), { account } = useAccount();
  return account ? null : server === 'none' ? saveBackup : () => navigate('/account');
}
export async function saveBackup(): Promise<void> {
  try { await platform.saveFile(`lola-speak-${new Date().toLocaleDateString('sv')}.db`, await backend.exportDb()); } catch (e) { console.error(e); toast(t('web.speech.failed')); }
}

/** One award between two palms, in front of a turning star. */
export function Award({ a, fresh }: { a: AchievementItem; fresh?: boolean }) {
  return (
    <div className="award"><img className="star" src="/img/achievement_star_glow.webp" alt="" />
      {fresh ? <><h1 className="shine">{t('screen.congratulations.header.label')}</h1><p>{t('screen.congratulations.subtitle.label')}</p></> : <h1>{t('screen.journey.completed.award.earned.header.label')}</h1>}
      <Pic src={a.image} icon="ic_crown" size={64} style={{ width: 168, height: 168, background: 'none', margin: '16px 0' }} />
      <Palms><b>{achievementTitle(a)}</b><b className="shine">{t('achievements.level', a.level)}</b></Palms>
      <p className="muted">{achievementResult(a)}</p></div>);
}
export function Palms({ children }: { children: React.ReactNode }) {
  return <div className="palms"><img src="/img/palm_left.webp" alt="" /><div className="col center" style={{ gap: 4 }}>{children}</div><img src="/img/palm_right.webp" alt="" /></div>;
}
export function AwardSheet({ a, fresh, onClose }: { a: AchievementItem; fresh?: boolean; onClose: () => void }) {
  const save = useSave();
  return (
    <Sheet onClose={onClose}><Award a={a} fresh={fresh} />
      {save ? <><button className="btn block" onClick={async () => { await save(); onClose(); }}>{t('screen.profile.auth.header')}</button><button className="btn text block" onClick={onClose}>{t('common.no.thanks')}</button></> : <button className="btn block" onClick={onClose}>{t('common.continue')}</button>}</Sheet>);
}
/** "Award Progress!": the next level of every award. */
export function AwardProgress({ list }: { list: AchievementItem[] }) {
  return (
    <div className="col" style={{ gap: 20, width: '100%' }}><h1 className="center">{t('screen.journey.completed.award.progress.header.label')}</h1>
      {list.map((a) => <div key={a.type} className="row"><Pic src={a.image} icon="ic_crown" style={{ width: 84, height: 84, background: 'none', flex: 'none' }} />
        <div className="grow col" style={{ gap: 6 }}><b>{achievementTitle(a)}</b><b className="shine small">{t('achievements.level', a.level)}</b><Bar value={a.progress / a.amount} /><span className="muted small">{achievementResult(a, true)}</span></div></div>)}</div>);
}

export function Week({ days }: { days: StreakDay[] }) {
  return <div className="week">{days.map((d) => <div key={d.date} className={d.date === new Date().toLocaleDateString('sv') ? 'today' : ''}><i className={d.state}>{d.state === 'ACTIVE' ? '✓' : ''}</i>{new Date(`${d.date}T12:00`).toLocaleDateString(document.documentElement.lang, { weekday: 'short' })}</div>)}</div>;
}
/** The 30-day challenge: a gift at every goal. */
export function Challenge({ progress, days }: { progress: number; days: number[] }) {
  const last = days.at(-1)!;
  return (
    <div className="challenge"><Bar value={progress / last} />{days.filter((d) => d > 0).map((d) => (
      <span key={d} style={{ left: `${(d / last) * 100}%` }}><img src={`/img/ic_gift_${progress >= d ? 'unlocked' : 'locked'}.webp`} alt="" width={34} /><b className={progress >= d ? '' : 'muted'}>{d}</b></span>))}</div>);
}
/** UsersStreakComponent: the flame, the week and the challenge. */
export function Streak({ current, week, freezes, challenge, today }: { current: number; week: StreakDay[]; freezes: number; challenge: { progress: number; days: number[] }; today: boolean }) {
  return (
    <div className="card col center streak" id="streak"><div className="col center" style={{ alignItems: 'center', gap: 0 }}><Icon name="ic_flame_40" size={72} style={{ filter: today ? undefined : 'grayscale(1)' }} /><b style={{ fontSize: 40, lineHeight: 1.1 }}>{current}</b><span>{t('screen.profile.progress.streak.title', t('common.plural.days.without.digit.capitalized', current))}</span></div>
      <span className="freeze row" style={{ gap: 6 }} title={t('web.freeze', freezes)} aria-label={t('web.freeze', freezes)}><i>❄</i>{freezes}</span>
      <Week days={week} />
      {current === 1 && today && <b className="shine">{t('achievements.streak.challenge.started')}</b>}<b style={{ marginTop: 8 }}>{t('screen.my.progress.streak.days.challenge')}</b><Challenge {...challenge} /></div>);
}

/** What waits after a practice, one window after the other: the streak of the day, new awards, the offer of the widget and the question how the practice was. */
export function News({ onRated }: { onRated?: (typeChanged: boolean) => void }) {
  const [offer, setOffer] = useState(after.widget), [rate, setRate] = useState(after.rate);
  const [awards, setAwards] = useState<AchievementItem[]>([]), [ready, setReady] = useState(false);
  const [streak, setStreak] = useState<Parameters<typeof Streak>[0] | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [items, p] = await Promise.all([backend.progress.takeNewAchievements(), backend.progress.getProfile()]);
      if (!alive) return;
      setAwards(items);
      const today = p.week.findLast((d) => d.state === 'ACTIVE')?.date ?? '';
      if (p.todayActive && settings().streakShown !== today) { updateSettings({ streakShown: today }); setStreak({ current: p.currentStreak, week: p.week, freezes: p.freezes, challenge: p.challenge, today: true }); }
      setReady(true);
    })().catch(console.error);
    return () => { alive = false; };
  }, []);
  if (!ready) return null;
  if (streak) return <Sheet onClose={() => setStreak(null)}><Streak {...streak} /><button className="btn block" onClick={() => setStreak(null)}>{t('common.continue')}</button></Sheet>;
  if (awards[0]) return <AwardSheet key={`${awards[0].type}${awards[0].level}`} a={awards[0]} fresh onClose={() => setAwards(awards.slice(1))} />;
  if (offer) return <WidgetOffer onClose={() => { after.widget = false; setOffer(false); }} />;
  return rate ? <RateSheet item={rate} onClose={(changed) => { after.rate = null; setRate(null); onRated?.(changed); }} /> : null;
}
