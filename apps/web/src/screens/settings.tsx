/** Settings with the daily reminder, "Download for offline use", backup and the English level. */
import { type EnglishLevel } from '@lolaspeak/data';
import { contentVersion, downloadContent, offlineStatus, platform, type DownloadProgress } from '@lolaspeak/platform';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { backend } from '../backend.ts';
import { language, LANGUAGES, setLanguage, t, type Language, type TextKey } from '../i18n.ts';
import { canRemind, getReminder, setReminder } from '../reminder.ts';
import { DEFAULT_TIME } from '../reminderPlan.ts';
import { updateSettings, useSettings } from '../settings.ts';
import { Bar, Confirm, Icon, levelName, Loading, Lottie, Page, Section, toast, useBack, useLoad } from '../ui.tsx';
import { canWidget, openWidget } from '../widget.tsx';
import { useAccountLine } from './account.tsx';

export const megabytes = (n: number) => `${Math.round(n / 1e6)} MB`;
const today = () => new Date().toLocaleDateString('sv');

/** The daily reminder and its time. */
function Reminder() {
  const { data, reload } = useLoad(getReminder, []), time = data?.time ?? DEFAULT_TIME;
  const set = async (on: boolean, at: string) => { await setReminder(on, at); reload(); };
  return (
    <><div className="list"><label className="item"><Icon name="bell" /><span className="grow">{t('screen.setting.toggle.notification.label')}</span><input type="checkbox" className="switch" checked={data?.on ?? false} onChange={(e) => void set(e.target.checked, time)} /></label>
      {data?.on && <label className="item"><span className="grow">{t('notifications.request.reminder')}</span><input type="time" className="chip" style={{ border: 0 }} value={time} onChange={(e) => { if (e.target.value) void set(true, e.target.value); }} /></label>}</div>
      <p className="muted small" style={{ marginTop: 8 }}>{t(platform.kind === 'desktop' ? 'web.reminder.pc' : 'web.reminder.web')}</p></>);
}

export function SettingsPage() {
  const s = useSettings(), account = useAccountLine();
  const { data, reload } = useLoad(() => Promise.all([backend.state.englishLevel(), backend.words.getDailyWordsCount(), backend.misc.getReports()]), []);
  const [restore, setRestore] = useState<Uint8Array | null>(null), [busy, setBusy] = useState(false);
  const link = (to: string, icon: string, title: string, value?: string) => <Link className="item" to={to}><Icon name={icon} /><span className="grow" style={{ minWidth: 0, overflowWrap: 'break-word' }}>{title}</span>{value && <span className="muted">{value}</span>}<Icon name="ic_chevron_right" /></Link>;
  const toggle = (title: string, on: boolean, change: (on: boolean) => void) => <label className="item"><span className="grow">{title}</span><input type="checkbox" className="switch" checked={on} onChange={(e) => change(e.target.checked)} /></label>;
  const run = async (job: () => Promise<void>) => { setBusy(true); try { await job(); } catch (e) { console.error(e); toast(e instanceof Error ? e.message : t('web.speech.failed')); } finally { setBusy(false); } };
  return (
    <Page title={t('common.settings')} back>
      {account !== null && <Section title={t('web.account.title')}><div className="list">{link('/account', 'ic_profile', account)}</div></Section>}
      {canRemind() && <Section title={t('notifications.request.title')}><Reminder /></Section>}
      <Section title={t('screen.journey.header')}><div className="list">
        {link('/english-level', 'ic_rocket', t('screen.settings.change.difficulty'), data && levelName(data[0]))}{link('/journey/settings', 'ic_nav_journey', t('screen.settings.journey.settings'))}{link('/language-test', 'ic_nav_words', t('onboarding.vocabulary.test.entrance.title'))}{link('/level-check', 'ic_book_with_tick', t('level.check.confirm'))}
        <label className="item"><span className="grow">{t('web.word_goal')}</span><select className="chip" value={data?.[1] ?? 4} onChange={async (e) => { await backend.words.saveDailyWordsCount(Number(e.target.value)); reload(); }}>{[...new Set([2, 4, 8, 12, 16, data?.[1] ?? 4])].sort((a, b) => a - b).map((n) => <option key={n}>{n}</option>)}</select></label>
        {canWidget() && <button className="item" onClick={() => void openWidget()}><Icon name="widget" /><span className="grow">{t('screen.settings.add.widget')}</span></button>}
        <label className="item"><Icon name="ic_translate_white" /><span className="grow">{t('screen.settings.change.language.title')}</span><select className="chip" value={language()} onChange={(e) => setLanguage(e.target.value as Language)}>{Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label></div></Section>
      <Section title={t('screen.speak.header')}><div className="list">
        {toggle(`${t('screen.pronunciation.score.title')}: ${t('screen.pronunciation.score.header')}`, !s.beginnerModel, (on) => updateSettings({ beginnerModel: !on }))}
        {toggle(t('screen.practice.modal.settings.show.virtual.companion.phrases'), s.subtitles, (subtitles) => updateSettings({ subtitles }))}{toggle(t('screen.practice.modal.settings.show.virtual.companion.translations'), s.translations, (translations) => updateSettings({ translations }))}
        {toggle(t('words.practice.speak.mode.skip.modal'), s.speakingOff, (speakingOff) => updateSettings({ speakingOff }))}</div></Section>
      <Section title={t('web.backup.title')}><p className="muted small" style={{ marginBottom: 12 }}>{t('web.backup.text')}</p><div className="row wrap">
        <button className="btn second grow" disabled={busy} onClick={() => void run(async () => { await platform.saveFile(`lola-speak-${today()}.db`, await backend.exportDb()); })}>{t('web.backup.save')}</button>
        <button className="btn second grow" disabled={busy} onClick={() => void run(async () => { const f = await platform.openFile(['db']); if (f) setRestore(f.bytes); })}>{t('web.backup.restore')}</button></div></Section>
      {data && data[2].length > 0 && <Section title={t('web.report.list', data[2].length)}><button className="btn second block" disabled={busy} onClick={() => void run(async () => { await platform.saveFile(`lola-speak-reports-${today()}.txt`, new TextEncoder().encode(data[2].map((r) => `${r.at}  ${r.where}\n${r.what}\n${r.text}\n`).join('\n'))); })}><Icon name="flag" />{t('web.report.save')}</button></Section>}
      {platform.kind === 'web' && <Section title={t('web.offline.title')}><div className="list">{link('/offline', 'ic_update_24', t('web.offline.title'))}</div><p className="muted small" style={{ marginTop: 8 }}>{t('web.storage.browser')}</p></Section>}
      <p className="muted small center" style={{ marginTop: 32 }}>{t('web.version', window.lolaDesktop?.version ?? __APP_VERSION__, contentVersion().version)}</p>
      {restore && <Confirm danger title={t('web.backup.restore')} text={t('web.backup.confirm')} yes={t('web.backup.restore')} onClose={() => setRestore(null)} onYes={() => void run(async () => { await backend.importDb(restore); toast(t('web.backup.restored')); setTimeout(() => { location.replace('#/journey'); location.reload(); }, 800); })} />}
    </Page>);
}

export function OfflinePage() {
  const [p, setP] = useState<DownloadProgress | null>(null), [on, setOn] = useState(false), [error, setError] = useState<string | null>(null);
  const [space, setSpace] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => {
    offlineStatus().then(setP, (e: unknown) => setError(String(e)));
    void navigator.storage.estimate().then((x) => setSpace((x.quota ?? 0) - (x.usage ?? 0)));
    return () => stop.current?.abort();
  }, []);
  const start = async () => {
    setOn(true); setError(null); stop.current = new AbortController();
    try { await downloadContent(setP, stop.current.signal); } catch (e) { console.error(e); setError(t('web.offline.failed')); } finally { setOn(false); }
  };
  const done = p !== null && p.files === p.totalFiles, left = p ? p.totalBytes - p.bytes : 0;
  return (
    <Page fill back title={t('web.offline.title')}><div className="col center" style={{ margin: 'auto 0', gap: 18 }}><Icon name={done ? 'ic_green_tick_in_circle_56' : 'ic_update_24'} size={72} style={{ margin: '0 auto' }} />
      <p className="muted">{done ? t('web.offline.done') : t('web.offline.text', p ? megabytes(p.totalBytes) : '…')}</p>
      {p && !done && <><Bar value={p.bytes / p.totalBytes} /><p className="small muted">{megabytes(p.bytes)} / {megabytes(p.totalBytes)} · {p.files}/{p.totalFiles}</p></>}
      {space !== null && !done && left > space && <p className="weak">{t('web.offline.space', megabytes(left), megabytes(space))}</p>}{error && <p className="bad" role="alert">{error}</p>}</div>
      <div className="bottom">{p && !done && <button className={`btn block${on ? ' second' : ''}`} onClick={() => (on ? stop.current?.abort() : void start())}>{t(on ? 'web.offline.stop' : 'web.offline.start')}</button>}</div></Page>);
}

/** Port of EnglishLevelActivity: the level, then what changes in the Journey. */
const LEVELS = [['BEGINNER', 'english.level.beginner', 'english.level.beginner.subtitle'], ['INTERMEDIATE', 'english.level.intermediate', 'english.level.intermediate.subtitle'], ['ADVANCED', 'english.level.advanced', 'english.level.advanced.subtitle']] as const;
const CHANGES: Record<EnglishLevel, (from: EnglishLevel) => [what: 'AIChats' | 'Chats' | 'Episodes' | 'Pronunciation' | 'Words', text: TextKey][]> = {
  BEGINNER: () => [['AIChats', 'english.level.description.to.beginner.ai.chats'], ['Pronunciation', 'english.level.description.to.beginner.pronunciation'], ['Words', 'english.level.description.to.beginner.words'], ['Episodes', 'english.level.description.to.beginner.episodes']],
  INTERMEDIATE: (from) => (from === 'BEGINNER'
    ? [['AIChats', 'english.level.description.beginner.to.intermediate.ai.chats'], ['Pronunciation', 'english.level.description.beginner.to.intermediate.pronunciation'], ['Words', 'english.level.description.beginner.to.intermediate.words'], ['Episodes', 'english.level.description.beginner.to.intermediate.episodes']]
    : [['AIChats', 'english.level.description.advanced.to.intermediate.ai.chats'], ['Chats', 'english.level.description.advanced.to.intermediate.guided.speaking'], ['Pronunciation', 'english.level.description.advanced.to.intermediate.pronunciation'], ['Words', 'english.level.description.advanced.to.intermediate.words']]),
  ADVANCED: () => [['AIChats', 'english.level.description.to.advanced.ai.chats'], ['Chats', 'english.level.description.to.advanced.guided.speaking'], ['Pronunciation', 'english.level.description.to.advanced.pronunciation'], ['Words', 'english.level.description.to.advanced.words']],
};
export function EnglishLevelPage() {
  const close = useBack('/settings'), { data: now, error } = useLoad(() => backend.state.englishLevel(), []);
  const [picked, setPicked] = useState<EnglishLevel | null>(null), [from, setFrom] = useState<EnglishLevel | null>(null), level = picked ?? now;
  const button = (press: () => void, disabled = false) => <div className="bottom"><button className="btn block" disabled={disabled} onClick={press}>{t('screen.practice.guide.control.next')}</button></div>;
  if (!level || !now) return <Page blue back><Loading error={error} /></Page>;
  if (from) return <LevelChanges from={from} to={level} button={(ready) => button(close, !ready)} />;
  return (
    <Page fill blue right={<button className="icon-btn" aria-label={t('screen.practice.modal.exit.button.close')} onClick={close}><Icon name="ic_close" /></button>}>
      <h1 className="center" style={{ margin: '12px 0 28px' }}>{t('english.level.settings.header')}</h1>
      <div className="options" role="radiogroup">{LEVELS.map(([l, title, text]) => <button key={l} role="radio" aria-checked={level === l} className={`option row${level === l ? ' picked' : ''}`} onClick={() => setPicked(l)}><img src={`/img/${l.toLowerCase()}.webp`} alt="" width={52} /><span className="grow">{t(title)}<br /><small className="muted">{t(text)}</small></span></button>)}</div>
      {button(() => { if (level === now) close(); else void backend.state.saveUsersLevel(level).then(() => setFrom(now)); })}</Page>);
}
/** One change after the other appears, then it goes on. */
function LevelChanges({ from, to, button }: { from: EnglishLevel; to: EnglishLevel; button: (ready: boolean) => ReactNode }) {
  const [n, setN] = useState(0);
  useEffect(() => { const timers = [200, 1700, 3200, 4700, 6300].map((ms, i) => setTimeout(() => setN(i + 1), ms)); return () => timers.forEach(clearTimeout); }, []);
  return (
    <Page fill blue><div className="invitation"><h1 className="shine">{levelName(from)} → {levelName(to)}</h1><p>{t('english.level.description.header')}</p>
      <div className="changes">{CHANGES[to](from).map(([what, text], i) => <div key={text} className="row" style={{ visibility: i < n ? 'visible' : 'hidden' }}>{i < n && <><Lottie name={`EnglishLevelAnimation${what}.json`} loop={false} style={{ width: 54, height: 54 }} /><p className="appear">{t(text)}</p></>}</div>)}</div></div>{button(n > 4)}</Page>);
}
