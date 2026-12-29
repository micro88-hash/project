/** Courses and their episodes. Ports of the modules courselist, episodes, moreaboutcourse and episodeinfo. */
import type { CourseDetails, CoursePreview } from '@lolaspeak/data';
import { resolveMedia } from '@lolaspeak/platform';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { oneOf, t } from '../i18n.ts';
import { LOSCAR, settings, updateSettings } from '../settings.ts';
import { Bar, Icon, levelName, Loading, Loscar, Page, Pic, Ring, scoreColor, Section, Sheet, useLoad } from '../ui.tsx';
import { Palms } from './awards.tsx';

const CourseTitle = ({ src, title }: { src: string | null; title: string }) => (resolveMedia(src) ? <img className="course-title" src={resolveMedia(src)!} alt={title} loading="lazy" /> : <b className="course-title">{title}</b>);
const time = (seconds: number) => { const s = Math.round(seconds); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} ${t('common.minutes.short')}`; };

export function CourseCard({ c, big }: { c: CoursePreview; big?: boolean }) {
  const won = c.episodes > 0 && c.episodesFinished >= c.episodes;
  return (
    <Link className={`course-card${big ? ' big' : ''}`} to={`/course/${c.courseId}`}>
      <span className="poster"><Pic src={c.courseCoverImage_136_192 || c.background} icon="ic_journey_episode_32" />{won && <Loscar value={1} height={big ? 120 : 80} />}</span>
      <span className="col grow"><CourseTitle src={c.courseTitleImage_190_80} title={c.title} />{big && <span className="small muted">{levelName(c.englishLevel)}</span>}
        <span className="muted small">{c.episodesFinished}/{c.episodes} {t('screen.courses.row.episodes', c.episodes)}</span>{big && <Bar value={c.episodes ? c.episodesFinished / c.episodes : 0} />}</span>
      {won && <Icon name="ic_green_tick_in_circle_24" style={{ position: 'absolute', top: 10, right: 10 }} />}</Link>);
}
export function CoursesPage() {
  const { data, error } = useLoad(() => backend.speak.getCourses(), []);
  return <Page wide back title={t('screen.speak.practice.experiences')}>{!data ? <Loading error={error} /> : <div className="grid courses">{data.map((c) => <CourseCard key={c.courseId} c={c} big />)}</div>}</Page>;
}

// ------------------------------------------------------------------ one course
/** What was done of an episode: the pronunciation and the tips count after the training only. */
function Done({ e }: { e: CourseDetails['episodes'][number] }) {
  const p = e.progress, trained = p?.trainingQuality != null;
  const part = (icon: string, on: boolean, label: string) => <i className={on ? 'on' : ''} title={label} role="img" aria-label={`${label}${on ? ' ✓' : ''}`}><Icon name={icon} /></i>;
  return (
    <span className="parts">{part('ic_training_icon', trained, t('episode.info.training.mode.title'))}{part('ic_pronunciation_icon', trained && e.accent !== null, t('episode.info.part.pronunciation.title'))}
      {e.info.tipsCount > 0 && part('ic_tips_icon', trained && p.tipsPassed >= e.info.tipsCount, t('episode.info.tips.title'))}{part('ic_action_icon', (p?.oscarQuality ?? 0) >= LOSCAR, t('episode.info.oscar.mode.title'))}</span>);
}
export function CoursePage() {
  const id = Number(useParams().id);
  const { data, error } = useLoad(() => backend.speak.getCourse(id), [id]);
  const [open, setOpen] = useState<'about' | 'loscar' | null>(null);
  const next = useRef<HTMLAnchorElement>(null);
  const won = data?.episodes.filter((e) => (e.progress?.oscarQuality ?? 0) >= LOSCAR).length ?? 0;
  // the Loscar mode opens with the first tips, or with the training of an episode without tips
  const unlocked = data?.episodes.some(({ info, progress: p }) => p && (p.tipsPassed > 0 || info.tipsCount === 0)) === true;
  useEffect(() => {
    if (!data) return;
    const seen = settings(), panel = won ? 'progress' : unlocked ? 'unlocked' : null;
    if (next.current?.previousElementSibling) next.current.scrollIntoView({ block: 'center' });
    if (!seen.coursesSeen.includes(id)) { updateSettings({ coursesSeen: [...seen.coursesSeen, id] }); setOpen('about'); }
    else if (panel && !seen.loscarSeen.includes(panel)) { updateSettings({ loscarSeen: [...seen.loscarSeen, panel] }); setOpen('loscar'); }
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return <Page back><Loading error={error} /></Page>;
  const { info, episodes } = data, count = episodes.length, all = won >= count, done = `${won}/${count}`, mode = t('episode.info.oscar.mode.title');
  const now = episodes.find((e) => e.progress?.trainingQuality == null) ?? episodes.find((e) => (e.progress?.oscarQuality ?? 0) < LOSCAR);
  return (
    <Page back title={info.title}>
      <div className="course-head"><Pic src={info.overviewCoverImage_375_280 || info.background} icon="ic_journey_episode_32" size={56} /><CourseTitle src={info.overviewTitleImage_280_120} title={info.title} /></div>
      <button className="btn second block" onClick={() => setOpen('about')}>{t('screen.course.about')}</button>
      <div className="episodes">{episodes.map((e, i) => (
        <Link key={e.info.id} ref={e === now ? next : undefined} to={`/episode/${e.info.id}`}><i className="number">{i + 1}</i>
          <span className="item"><Pic src={e.info.cover} icon="ic_journey_episode_32" /><span className="grow col"><b>{e.info.name}</b><span className="muted small">{time(e.info.duration)}</span><Done e={e} /></span>
            {e === now && <span className="btn low">{t('screen.practice.guide.control.next')}<Icon name="ic_chevron_right" size={18} /></span>}</span></Link>))}</div>
      {(won > 0 || unlocked) && <button className="loscar-panel" onClick={() => setOpen('loscar')}><Loscar value={won / count} height={84} />{won > 0
        ? <span><b>{t(all ? 'screen.episodes.modal.episode.oscar.progress.title.bravo' : 'screen.episodes.modal.episode.oscar.progress.title')}</b>{all ? t('screen.episodes.modal.episode.oscar.progress.description.completed') : t('screen.episodes.modal.episode.oscar.progress.miniwidget', done)}</span>
        : <span>{t('screen.episodes.modal.episode.oscar.unlocked.miniwidget', mode)}</span>}</button>}
      {open === 'about' && <AboutCourse data={data} onClose={() => setOpen(null)} />}
      {open === 'loscar' && <Sheet onClose={() => setOpen(null)}>{all
        ? <div className="award"><img className="star" src="/img/achievement_star_glow.webp" alt="" /><h1>{t('screen.journey.completed.award.earned.header.label')}</h1><Loscar value={1} height={168} /><Palms><CourseTitle src={info.courseTitleImage_190_80} title={info.title} /></Palms><p className="muted">{t('screen.episodes.modal.episode.oscar.progress.description.completed')}</p></div>
        : <div className="col center" style={{ alignItems: 'center', gap: 20 }}><h1>{t(won ? 'screen.episodes.modal.episode.oscar.progress.title' : 'screen.episodes.modal.episode.oscar.unlocked.title')}</h1>
          {won ? <Palms><b>{t('screen.episodes.modal.episode.oscar.progress.description', done, mode)}</b></Palms> : <p className="muted" style={{ maxWidth: 300 }}>{t('screen.episodes.modal.episode.oscar.unlocked.description', mode)}</p>}<Loscar value={won / count} height={240} /></div>}
        <button className="btn block" onClick={() => setOpen(null)}>{t('common.continue')}</button></Sheet>}
    </Page>);
}
/** "More About Course": what it is about, for whom, and how many words of every kind it has. */
function AboutCourse({ data: { info, benefits }, onClose }: { data: CourseDetails; onClose: () => void }) {
  const stats = [[t('screen.course.about.phrasal.verbs'), info.courseStatsPhrasalVerbs, '#ff8a3d'], [t('screen.course.about.advanced.vocabulary'), info.courseStatsAdvancedVocabulary, '#4d8df3'], [t('screen.course.about.slang'), info.courseStatsSlang, '#3dcf6b'], [t('screen.course.about.idioms'), info.courseStatsIdioms, '#eb6eff']] as const;
  const most = Math.max(1, ...stats.map(([, n]) => n));
  return (
    <Sheet onClose={onClose}>
      <div className="center"><CourseTitle src={info.courseTitleImage_190_80 ?? info.overviewTitleImage_280_120} title={info.title} /></div>
      {info.description && <p className="muted pre center">{info.description}</p>}
      {benefits.length > 0 && <Section title={t('screen.course.about.you.will.learn')}><div className="list">{benefits.map((b) => <div className="item" key={b.id}><Pic src={b.image} /><span className="grow">{b.description}</span></div>)}</div></Section>}
      <div className="row" style={{ marginTop: 12 }}><img src={`/img/${info.englishLevel.toLowerCase()}.webp`} alt="" width={32} height={32} /><b>{levelName(info.englishLevel)}</b></div>
      {stats.map(([label, n, color]) => <div key={label}><div className="row between small" style={{ marginBottom: 6 }}><span>{label}</span><b>{n}</b></div><Bar value={n / most} color={color} /></div>)}
      <button className="btn block" style={{ marginTop: 12 }} onClick={onClose}>{t('common.continue')}</button></Sheet>);
}

// ------------------------------------------------------------------ one episode
/** A part of an episode. The one that is next has a picture, a finished one its result. */
function Part({ to, icon, picture, title, text, state, side }: { to: string; icon: string; picture?: string; title: string; text?: string | undefined; state: 'LOCKED' | 'ACTIVE' | 'DONE'; side?: ReactNode }) {
  const inside = <><Icon name={icon} size={28} /><span className="grow"><b>{title}</b>{text && <span className="muted small">{text}</span>}</span>{side || (state === 'LOCKED' ? <Icon name="ic_lock_grey_24" /> : state === 'ACTIVE' && picture ? <img src={picture} alt="" /> : <Icon name="ic_chevron_right" />)}</>;
  return <div className={`part ${state}`}><i>{state === 'DONE' && <Icon name="check" size={16} />}</i>{state === 'LOCKED' ? <button className="item" disabled>{inside}</button> : <Link className="item" to={to}>{inside}</Link>}</div>;
}
export function EpisodeInfoPage() {
  const id = Number(useParams().id);
  const { data: e, error } = useLoad(() => backend.speak.getEpisode(id), [id]);
  const [say] = useState(() => ({ good: oneOf('episode.info.practice.success'), fair: oneOf('episode.info.practice.failure'), loscar: oneOf('episode.info.oscar.success'), almost: oneOf('episode.info.oscar.failure'), accent: [1, 2, 3].map((n) => oneOf(`screen.pronunciation.score.text.level_${n}`)) }));
  if (!e) return <Page back><Loading error={error} /></Page>;
  const p = e.progress, training = p?.trainingQuality ?? 0, loscar = p?.oscarQuality ?? 0, tips = p?.tipsPassed ?? 0, trained = training > 0;
  const ring = (n: number, color = scoreColor(n)) => <Ring value={n / 100} size={56} color={color} />;
  return (
    <Page back title={e.name}>
      <div className="stage" style={{ marginBottom: 20 }}><Pic src={e.cover} icon="ic_journey_episode_32" size={56} /></div>
      <div className="parts-list">
        <Part to={`/episode/${id}/practice`} icon="ic_training_icon" picture="/img/ep_info_training.webp" title={t('episode.info.training.mode.title')} state={trained ? 'DONE' : 'ACTIVE'}
          text={trained ? (training >= LOSCAR ? say.good : say.fair) : t('episode.info.training.mode.description')} side={trained && ring(training)} />
        <Part to={`/pronunciation/episode/${id}`} icon="ic_pronunciation_icon" picture="/img/ep_info_pronunciation.webp" title={t('episode.info.part.pronunciation.title')} state={trained ? 'DONE' : 'LOCKED'}
          text={trained && e.accent !== null ? say.accent[e.accent < 30 ? 0 : e.accent < 70 ? 1 : 2] : t('episode.info.part.pronunciation.description')} side={trained && e.accent !== null && ring(e.accent)} />
        {e.tipsCount > 0 && <Part to={`/episode/${id}/tips`} icon="ic_tips_icon" picture="/img/ep_info_tips.webp" title={t('episode.info.tips.title')} state={!trained ? 'LOCKED' : tips >= e.tipsCount ? 'DONE' : 'ACTIVE'}
          text={t('episode.info.tips.description')} side={trained && <b style={{ color: 'var(--yellow)' }}>{tips}/{e.tipsCount}</b>} />}
        <Part to={`/episode/${id}/practice?loscar=1`} icon="ic_action_icon" picture="/img/ep_info_oscar.webp" title={t('episode.info.oscar.mode.title')} state={loscar > 0 ? 'DONE' : tips > 0 || (trained && e.tipsCount === 0) ? 'ACTIVE' : 'LOCKED'}
          text={loscar > 0 ? (loscar >= LOSCAR ? say.loscar : say.almost) : t('episode.info.oscar.mode.description')} side={loscar >= LOSCAR ? <Loscar value={1} height={64} /> : loscar > 0 && ring(loscar, 'var(--red)')} />
        {e.segmentProgress.length > 0 && <Part to={`/episode/${id}/review`} icon="ic_review_icon" title={t('screen.practice.recording.blurview.label')} state="DONE" />}
      </div>
    </Page>);
}
