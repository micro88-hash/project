/** Profile, the Hall of Fame and the list of one kind of award. The weekly league needs other people's results and is not in the offline app. */
import { ACHIEVEMENT_TYPES, type AchievementItem, type CoursePreview } from '@lolaspeak/data';
import { resolveMedia } from '@lolaspeak/platform';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { t } from '../i18n.ts';
import { Bar, Icon, levelName, Loading, Loscar, Page, Pic, Sheet, useLoad } from '../ui.tsx';
import { achievementTitle, AwardSheet, News, Palms, saveBackup, Streak } from './awards.tsx';

const AWARDS = ACHIEVEMENT_TYPES.filter((x) => x !== 'UNSPEAKABLE'), ORDER = { COMPLETED: 0, STARTED: 1, LOCKED: 2 };

export function ProfilePage() {
  const [params] = useSearchParams();
  const { data, error, reload } = useLoad(() => backend.progress.getProfile(), []);
  const [name, setName] = useState<string | null>(null), [award, setAward] = useState<AchievementItem | null>(null);
  const strip = useRef<HTMLDivElement>(null), toStreak = params.get('streak') === '1';
  useEffect(() => { if (data && toStreak) document.getElementById('streak')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [data === undefined, toStreak]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return <Page title={t('screen.profile.header')}><Loading error={error} /></Page>;
  const awards = data.achievements.filter((a) => a.type !== 'UNSPEAKABLE').sort((a, b) => ORDER[a.state] - ORDER[b.state]);
  const move = (n: number) => strip.current?.scrollBy({ left: n * 180, behavior: 'smooth' });
  const number = (n: number, label: string) => <div className="card center" style={{ padding: '24px 16px' }}><Palms><b style={{ fontSize: 48, lineHeight: 1.1 }}>{n}</b><span className="small" style={{ maxWidth: 170 }}>{label}</span></Palms></div>;
  return (
    <Page title={t('screen.profile.header')} right={<Link to="/settings" className="icon-btn" aria-label={t('common.settings')}><Icon name="ic_setting" /></Link>}>
      <div className="col" style={{ gap: 16 }}>
        <div className="row"><Pic src={null} icon="ic_profile" size={40} style={{ width: 64, height: 64, borderRadius: '50%', flex: 'none' }} /><button className="grow" onClick={() => setName(data.username ?? '')}><h2>{data.username || t('onboarding.fill.name.placeholder')} <Icon name="ic_edit_white_24" size={16} /></h2><p className="muted">{levelName(data.englishLevel)}</p></button></div>
        <button className="btn block" onClick={() => void saveBackup()}>{t('screen.profile.auth.header')}</button>
        <Streak current={data.currentStreak} week={data.week} freezes={data.freezes} challenge={data.challenge} today={data.todayActive} />
        {number(data.wordsLearned, t('screen.profile.progress.words.spoken'))}
        <div className="card"><div className="row between"><h2>{t('screen.profile.progress.hall.of.fame.title')}</h2><Link className="chip" style={{ textDecoration: 'none', background: 'var(--card2)' }} to="/hall-of-fame">{t('common.all')}<Icon name="ic_chevron_right" size={18} /></Link></div>
          <div className="carousel"><button className="icon-btn" aria-label={t('common.back')} onClick={() => move(-1)}><Icon name="ic_chevron_right" style={{ transform: 'scaleX(-1)' }} /></button>
            <div className="strip" ref={strip}>{awards.map((a) => <button key={`${a.type}${a.level}`} aria-label={`${achievementTitle(a)} ${a.level}`} className={a.state} onClick={() => { if (a.state === 'COMPLETED') setAward(a); }}><Pic src={a.image} icon="ic_crown" size={48} style={{ width: 160, height: 160, background: 'none' }} /></button>)}</div>
            <button className="icon-btn" aria-label={t('screen.practice.guide.control.next')} onClick={() => move(1)}><Icon name="ic_chevron_right" /></button></div></div>
        {number(data.minutes, t('screen.profile.progress.minutes.in.app'))}
      </div>
      {award && <AwardSheet a={award} onClose={() => setAward(null)} />}<News />
      {name !== null && <Sheet title={t('onboarding.fill.name.header')} onClose={() => setName(null)}><input className="input" autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /><button className="btn block" disabled={!name.trim()} onClick={async () => { await backend.misc.updatePreferences({ username: name.trim() }); setName(null); reload(); }}>{t('common.save')}</button></Sheet>}
    </Page>);
}

const UNITS = { LORD_OF_TIME: 'common.plural.minutes', PRONUNCIATION_GURU: 'common.plural.phrases', SPEAKING_MASTER: 'common.plural.words', STREAKS_POWER: 'common.plural.days', UNSPEAKABLE: 'common.plural.words.learned' } as const;
function Medal({ a, onOpen }: { a: AchievementItem; onOpen: () => void }) {
  const open = a.state === 'STARTED' && a.progress > 0;
  return (
    <button className="medal" disabled={a.state !== 'COMPLETED'} onClick={onOpen}><Pic src={a.image} icon="ic_crown" size={40} style={{ width: 124, height: 124, background: 'none' }} />
      <b>{open && <>{a.progress}<span className="muted">/</span></>}<span className={a.state === 'COMPLETED' ? '' : 'muted'}>{a.amount}</span></b><span className="muted small">{t(UNITS[a.type], a.amount).replace(String(a.amount), '').trim()}</span>
      <Bar value={a.state === 'COMPLETED' ? 1 : a.state === 'STARTED' ? a.progress / a.amount : 0} /></button>);
}
function LoscarMedal({ c }: { c: CoursePreview }) {
  const title = resolveMedia(c.overviewTitleImage_280_120);
  return <Link className="medal" to={`/course/${c.courseId}`}><Loscar value={c.episodes ? c.episodesFinished / c.episodes : 0} />{title ? <img src={title} alt={c.title} style={{ width: 88, height: 38, objectFit: 'contain' }} /> : <b className="small">{c.title}</b>}<span className="muted small">{c.episodesFinished}/{c.episodes}</span></Link>;
}
const load = async () => {
  const [profile, courses] = await Promise.all([backend.progress.getProfile(), backend.speak.getCourses()]);
  return { profile, courses: courses.filter((c) => c.episodes > 0) };
};

const ABOUT = { LORD_OF_TIME: 'achievements.lord.of.time.description', PRONUNCIATION_GURU: 'achievements.pronunciation.guru.description', SPEAKING_MASTER: 'achievements.speaking.master.description', STREAKS_POWER: 'achievements.streak.power.description' } as const;
export function HallOfFamePage() {
  const { data, error } = useLoad(load, []);
  const [award, setAward] = useState<AchievementItem | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // every row starts at the award before the one that is in progress
  useEffect(() => { box.current?.querySelectorAll<HTMLElement>('.scroll').forEach((row) => { const n = Number(row.dataset.at); if (n > 0) row.scrollTo({ left: n * 140 }); }); }, [data]);
  if (!data) return <Page back title={t('screen.profile.progress.hall.of.fame.title')}><Loading error={error} /></Page>;
  const group = (to: string, title: string, text: string, at: number, list: React.ReactNode) => (
    <div className="card col" key={to}><Link to={to} className="row between" style={{ textDecoration: 'none' }}><h2>{title}</h2><Icon name="ic_chevron_right" /></Link><p className="muted small">{text}</p><div className="scroll medals" data-at={at}>{list}</div></div>);
  return (
    <Page wide back title={t('screen.profile.progress.hall.of.fame.title')}><div className="col" style={{ gap: 16 }} ref={box}>
      {group('/awards/LOSCAR', t('screen.profile.progress.hall.of.fame.loscar.awards'), t('screen.profile.progress.subtitle'), data.courses.findIndex((c) => c.episodesFinished < c.episodes) - 1, data.courses.map((c) => <LoscarMedal key={c.courseId} c={c} />))}
      {(['LORD_OF_TIME', 'PRONUNCIATION_GURU', 'SPEAKING_MASTER', 'STREAKS_POWER'] as const).map((type) => { const list = data.profile.achievements.filter((a) => a.type === type); return list.length > 0 && group(`/awards/${type}`, achievementTitle(list[0]!), t(ABOUT[type]), list.findIndex((a) => a.state !== 'COMPLETED') - 1, list.map((a) => <Medal key={a.level} a={a} onOpen={() => setAward(a)} />)); })}
    </div>{award && <AwardSheet a={award} onClose={() => setAward(null)} />}</Page>);
}
/** All awards of one kind (AchievementListActivity). */
export function AwardsPage() {
  const type = useParams().type!, navigate = useNavigate();
  const { data, error } = useLoad(load, []);
  const [award, setAward] = useState<AchievementItem | null>(null);
  const known = type === 'LOSCAR' || (AWARDS as readonly string[]).includes(type);
  useEffect(() => { if (!known) navigate('/hall-of-fame', { replace: true }); }, [known, navigate]);
  const list = data?.profile.achievements.filter((a) => a.type === type) ?? [];
  return (
    <Page wide back title={type === 'LOSCAR' ? t('screen.profile.progress.hall.of.fame.loscar.awards') : list[0] && achievementTitle(list[0])}>{!data ? <Loading error={error} />
      : <div className="medals all">{type === 'LOSCAR' ? data.courses.map((c) => <LoscarMedal key={c.courseId} c={c} />) : list.map((a) => <Medal key={a.level} a={a} onOpen={() => setAward(a)} />)}</div>}
      {award && <AwardSheet a={award} onClose={() => setAward(null)} />}</Page>);
}
