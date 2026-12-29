/** The Speak tab and its lists: AI speaking, chats and phrase packs. Ports of the modules speak, freespeaking, freespeakingcategory, readingchats and phrasepacklist. */
import type { ChatDifficulty, ChatPreview, PackPreview, Topic } from '@lolaspeak/data';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { t } from '../i18n.ts';
import { settings, updateSettings, useSettings } from '../settings.ts';
import { Tour } from '../tour.tsx';
import { Bar, Dashes, Icon, levelName, Loading, Page, Pic, ProfileLink, Section, Sheet, useLoad } from '../ui.tsx';
import { CourseCard } from './courses.tsx';
import { sectionColor } from './kinds.ts';

const LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const;
const All = ({ to }: { to: string }) => <Link className="chip" to={to} style={{ textDecoration: 'none' }}>{t('common.all')}<Icon name="ic_chevron_right" size={16} /></Link>;
const Done = ({ size = 24 }: { size?: number }) => <Icon name="ic_tick_in_green_circle_32" size={size} />;

// ------------------------------------------------------------------ the tab
/** Of every category the topic that was begun, else the first one. */
const nextTopic = (topics: Topic[]) => topics.find((x) => x.progress && !x.progress.completed) ?? topics[0]!;
/** The next chat with a partner. A new one is an open conversation, for beginners one with given answers. */
function nextChat(chats: ChatPreview[], beginner: boolean) {
  const c = chats.find((x) => !x.progress.some((p) => p.completed)) ?? chats[0]!;
  return { ...c, level: c.progress.at(-1)?.level ?? (beginner ? 'BEGINNER' : 'GUIDED_SPEAKING') };
}

export function SpeakPage() {
  const { data, error } = useLoad(async () => {
    const [topics, chats, courses, packs, level] = await Promise.all([backend.speak.getFreeSpeakingByTopics(), backend.speak.getReadingChats(), backend.speak.getCourses(), backend.speak.getPhrasePacks(), backend.state.englishLevel()]);
    return { courses, packs: packs.packs, topics: [...new Map(topics.filter((c) => c.topics.length).map((c) => nextTopic(c.topics)).map((x) => [x.info.id, x])).values()],
      chats: chats.filter((x) => x.chats.length).map((x) => ({ partner: x.partner, next: nextChat(x.chats, level === 'BEGINNER') })) };
  }, []);
  if (!data) return <Page wide title={t('screen.speak.header')}><Loading error={error} /></Page>;
  return (
    <Page wide title={t('screen.speak.header')} right={<ProfileLink />}>
      <Link to="/buddy" className="hero" style={{ textDecoration: 'none', '--c': 'var(--brand)' } as CSSProperties}><Icon name="ic_ai_stars_gradient_48" size={48} /><div className="grow"><h2>{t('screen.study.buddy.title')}</h2><p className="muted small">{t('onboarding.short.feedback.subtitle')}</p></div><Icon name="ic_chevron_right" /></Link>
      <Section title={t('screen.speak.practice.ai.speaking')} more={<All to="/topics" />}><div className="scroll tall">{data.topics.map((x, i) => (
        <Link key={x.info.id} className={`tile topic-tile g${i % 3}`} to={`/tutor/${x.info.id}`}><Pic src={x.info.image} icon="ic_journey_free_speaking_32" />{x.progress?.completed && <span className="mark"><Done /></span>}<b>{x.info.description}</b></Link>))}</div></Section>
      <Section title={t('screen.speak.practice.reading.chats')} more={<All to="/chats" />}><div className="scroll partners">{data.chats.map(({ partner, next }) => (
        <Link key={partner.id} className="partner" to={`/chat/${next.chat.id}/${next.level}`}><span className="face"><Pic src={partner.cover} className="avatar" icon="ic_journey_chats_32" />{next.progress.some((p) => p.completed) && <Done size={28} />}</span><b>{partner.name}</b><span className="muted small">{next.chat.title}</span></Link>))}</div></Section>
      <Section title={t('screen.speak.practice.experiences')} more={<All to="/courses" />}><div className="scroll wide">{data.courses.map((c) => <CourseCard key={c.courseId} c={c} />)}</div></Section>
      <Section title={t('screen.speak.practice.pronunciation')} more={<All to="/packs" />}><div className="scroll small">{data.packs.map((p) => (
        <Link key={p.id} className="partner pack" to={`/pronunciation/pack/${p.id}`}><span className="face"><Pic src={p.cover} icon="ic_journey_pronunciation_32" />{p.total > 0 && p.passed === p.total && <Done />}</span><span className="small strong">{p.title}</span></Link>))}</div></Section>
    </Page>);
}

// ------------------------------------------------------------------ AI speaking
/** One piece of the ring for every goal of the conversation. The star turns yellow with the first one. */
const Goals = ({ x }: { x: Topic }) => <Dashes size={34} total={x.info.goalsCount} done={x.progress?.goalsPassed ?? 0}><Icon name="star" size={16} color={(x.progress?.goalsPassed ?? 0) > 0 ? 'var(--yellow)' : '#ffffff66'} /></Dashes>;
const TopicRow = ({ x, now }: { x: Topic; now?: boolean }) => (
  <Link className={`item topic-row${now ? ' now-row' : ''}`} to={`/tutor/${x.info.id}`}><Pic src={x.info.image} icon="ic_journey_free_speaking_32" /><span className="grow strong">{x.info.description}</span>{now ? <Icon name="ic_chevron_right" color="var(--yellow)" /> : <Goals x={x} />}</Link>);

export function TopicsPage() {
  const [params, setParams] = useSearchParams();
  const category = Number(params.get('category')) || null, byTopic = params.has('topics');
  const { data, error } = useLoad(() => Promise.all([backend.speak.getFreeSpeakingByTopics(), backend.speak.getFreeSpeakingProgram()]), []);
  const title = t('screen.speak.practice.ai.speaking');
  if (!data) return <Page back title={title}><Loading error={error} /></Page>;
  const categories = data[0].filter((c) => c.topics.length), chosen = categories.find((c) => c.info.id === category);
  if (chosen) return <Page back title={<span className="row"><Pic src={chosen.info.smallImage ?? chosen.info.image} className="emblem" icon="ic_journey_free_speaking_32" />{chosen.info.name}</span>}><div className="list">{chosen.topics.map((x) => <TopicRow key={x.info.id} x={x} />)}</div></Page>;
  const tab = (on: boolean, label: string) => <button role="tab" aria-selected={byTopic === on} className={byTopic === on ? 'on' : ''} onClick={() => setParams(on ? { topics: '' } : {}, { replace: true })}>{label}</button>;
  return (
    <Page wide={byTopic} back title={title}>
      <div className="switcher" role="tablist">{tab(false, t('ai.speaking.program'))}{tab(true, t('ai.speaking.by.topic'))}</div>
      {!byTopic ? <Program sections={data[1].filter((s) => s.topics.length)} /> : <>
        <div className="scroll big">{categories.map((c) => { const x = nextTopic(c.topics); return (
          <div key={c.info.id} className="card pick"><span className="row"><Pic src={c.info.smallImage ?? c.info.image} className="emblem" icon="ic_journey_free_speaking_32" /><b className="grow">{c.info.name}</b><Goals x={x} /></span>
            <Pic src={x.info.image} className="figure" icon="ic_journey_free_speaking_32" size={56} /><b className="center">{x.info.description}</b><Link className="btn low" to={`/tutor/${x.info.id}`}>{t(x.progress ? 'common.continue' : 'personalizing.button.start')}</Link></div>); })}</div>
        <Section title={t('chats.list.all.topics.header')}><div className="grid big">{categories.map((c) => (
          <Link key={c.info.id} className="item category" to={`/topics?category=${c.info.id}`}><Pic src={c.info.image} className="emblem" icon="ic_journey_free_speaking_32" /><span className="grow"><b>{c.info.name}</b><Bar value={c.topics.filter((x) => x.progress?.completed).length / c.topics.length} /></span></Link>))}</div></Section></>}
    </Page>);
}
/** The sections one after the other. The one with the first topic that is not finished is open. */
function Program({ sections }: { sections: { info: { id: number; name: string }; topics: Topic[] }[] }) {
  const now = sections.flatMap((s) => s.topics).find((x) => !x.progress?.completed);
  const [open, setOpen] = useState(() => (sections.find((s) => now && s.topics.includes(now)) ?? sections.at(-1))?.info.id ?? null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { (list.current?.querySelector('.now-row') ?? list.current?.querySelector('.open'))?.scrollIntoView({ block: 'nearest' }); }, [open]);
  return (
    <div className="list" ref={list} style={{ gap: 16 }}>{sections.map((s, i) => { const on = open === s.info.id, done = s.topics.every((x) => x.progress?.completed); return (
      <div key={s.info.id} className={`program${on ? ' open' : ''}`} style={{ '--s': sectionColor(i) } as CSSProperties}>
        <button aria-expanded={on} onClick={() => setOpen(on ? null : s.info.id)}><h2>{s.info.name}</h2>{done && <i className="corner">✓</i>}</button>
        {on && <div className="list">{s.topics.map((x) => <TopicRow key={x.info.id} x={x} now={x === now} />)}</div>}</div>); })}</div>);
}

// ------------------------------------------------------------------ chats
const DIFFICULTIES: ChatDifficulty[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'GUIDED_SPEAKING'];
export const difficultyName = (d: ChatDifficulty) => (d === 'GUIDED_SPEAKING' ? t('screen.chats.difficulty.guided') : levelName(d));
/** The gauge of a level. The open conversation has the stars of the AI. */
const Gauge = ({ d, size }: { d: ChatDifficulty; size: number }) => (d === 'GUIDED_SPEAKING' ? <span className="gauge" style={{ width: size, height: size }}><Icon name="ic_ai_stars_gradient_48" size={size * 0.6} /></span> : <img src={`/img/chat_level_button_${d.toLowerCase()}.webp`} alt="" width={size} height={size} />);

export function ReadingChatsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { chatDifficulty: level, hints } = useSettings();
  const { data, error } = useLoad(() => backend.speak.getReadingChats(), []);
  const [choose, setChoose] = useState(false);
  const title = t('screen.speak.practice.reading.chats');
  if (!data) return <Page wide back title={title}><Loading error={error} /></Page>;
  const finished = (c: ChatPreview) => c.progress.some((p) => p.completed);
  const partner = data.find((x) => x.partner.id === Number(params.get('partner'))) ?? data[0];
  return (
    <Page wide back title={title} right={<button className="icon-btn difficulty" aria-label={`${t('screen.settings.change.difficulty')}: ${difficultyName(level)}`} title={difficultyName(level)} onClick={() => setChoose(true)}><Gauge d={level} size={44} /></button>}>
      <div className="scroll partners row-of" role="tablist">{data.map((x) => (
        <button key={x.partner.id} role="tab" aria-selected={x === partner} className={`partner${x === partner ? ' on' : ''}`} onClick={() => setParams({ partner: String(x.partner.id) }, { replace: true })}>
          <Dashes size={84} total={x.chats.length} done={x.chats.filter(finished).length}><Pic src={x.partner.cover} className="avatar" icon="ic_journey_chats_32" /></Dashes><b>{x.partner.name}</b><span className="muted small">{x.partner.description}</span></button>))}</div>
      {partner && <div className="grid chats">{partner.chats.map((c) => { const p = c.progress.find((x) => x.level === level); return (
        <Link key={c.chat.id} className="partner chat-tile" to={`/chat/${c.chat.id}/${level}`}><span className="face"><Pic src={c.chat.cover ?? c.chat.previewFirstFrame} className="avatar" icon="ic_journey_chats_32" size={48} />{p?.completed && <Done size={32} />}</span>
          <b>{c.chat.title}</b>{p && <span className="muted small">{Math.round(p.quality)}%</span>}<span className="btn low">{t(p ? 'common.continue' : 'screen.chats.action.button.label')}</span></Link>); })}</div>}
      <Tour id="chat-difficulty" when={!hints.includes('chat-difficulty') && data.some((x) => x.chats.some((c) => c.progress.some((p) => p.completed && p.level !== 'GUIDED_SPEAKING')))} hints={[{ at: '.difficulty', text: t('chats.list.difficulty.hint') }]} />
      {choose && <DifficultySheet onClose={() => setChoose(false)} onChoose={(d) => { updateSettings({ chatDifficulty: d }); setChoose(false); navigate({ search: params.toString() }, { replace: true }); }} />}
    </Page>);
}
function DifficultySheet({ onChoose, onClose }: { onChoose: (d: ChatDifficulty) => void; onClose: () => void }) {
  return <Sheet title={t('screen.settings.change.difficulty')} onClose={onClose}><div className="list">{DIFFICULTIES.map((d) => (
    <button key={d} className="item" aria-pressed={settings().chatDifficulty === d} onClick={() => onChoose(d)}><Gauge d={d} size={44} /><span className="grow strong">{difficultyName(d)}</span>{settings().chatDifficulty === d && <Icon name="ic_green_tick_in_circle_24" />}</button>))}</div></Sheet>;
}

// ------------------------------------------------------------------ phrase packs
function PackTile({ p }: { p: PackPreview }) {
  return (
    <Link className="tile" to={`/pronunciation/pack/${p.id}`}><Pic src={p.cover} icon="ic_journey_pronunciation_32" /><span className="level">{levelName(p.level)}</span>{p.total > 0 && p.passed === p.total && <span className="mark"><Done size={32} /></span>}
      <div className="cap">{p.title}{p.passed > 0 && p.passed < p.total && <div style={{ marginTop: 8 }}><Bar value={p.passed / p.total} color="var(--pronunciation)" /></div>}</div></Link>);
}
export function PacksPage() {
  const { data, error } = useLoad(() => backend.speak.getPhrasePacks(), []);
  const [category, setCategory] = useState(0), [level, setLevel] = useState('');
  const packs = data?.packs.filter((p) => (!category || p.categories.includes(category)) && (!level || p.level === level));
  return (
    <Page wide back title={t('screen.speak.practice.pronunciation')}>
      {!data ? <Loading error={error} /> : <>
        <div className="chips"><button className={`chip${level ? '' : ' on'}`} onClick={() => setLevel('')}>{t('screen.speak.filter.all.levels')}</button>{LEVELS.map((l) => <button key={l} className={`chip${level === l ? ' on' : ''}`} onClick={() => setLevel(l)}>{levelName(l)}</button>)}</div>
        <div className="chips" style={{ marginBottom: 12 }}><button className={`chip${category ? '' : ' on'}`} onClick={() => setCategory(0)}>{t('screen.speak.filter.all.categories')}</button>{data.categories.map((c) => <button key={c.id} className={`chip${category === c.id ? ' on' : ''}`} onClick={() => setCategory(c.id)}>{c.title}</button>)}</div>
        <div className="grid">{packs!.map((p) => <PackTile key={p.id} p={p} />)}</div>{!packs!.length && <p className="muted center">{t('web.empty')}</p>}</>}
    </Page>);
}
