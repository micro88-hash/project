import { MIN_AVAILABLE_ITEM_TYPES } from '@lolaspeak/data';
import { resolveMedia } from '@lolaspeak/platform';
import { effect } from '@lolaspeak/speech';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { backend } from '../backend.ts';
import { t } from '../i18n.ts';
import { Icon, levelName, Loading, Page, Pic, toast, useBack, useLoad } from '../ui.tsx';
import { Award, AwardProgress, Palms } from './awards.tsx';
import { SectionCard, type UnitCompleted } from './journey.tsx';
import { KINDS, sectionColor } from './kinds.ts';

export function SectionsPage() {
  const navigate = useNavigate();
  const { data, error } = useLoad(() => Promise.all([backend.journey.getJourneySections(), backend.state.englishLevel()]), []);
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (data) current.current?.scrollIntoView({ block: 'center' }); }, [data]);
  if (!data) return <Page back title={t('screen.journey.header')}><Loading error={error} /></Page>;
  const [sections, level] = data, now = sections.find((s) => !s.isCompleted);
  return (
    <Page back title={levelName(level)}><div className="sections">{sections.map((s) => (
      <SectionCard key={s.id} cardRef={s === now ? current : undefined} name={s.name} position={s.position} image={s.image} lessons={s.total} description={s.description} locked={s.locked} completed={s.isCompleted}
        progress={s === now ? (s.total ? s.completed / s.total : 0) : undefined} onClick={() => (s.locked ? toast(t('screen.journey.locked.content.hint.text')) : navigate(`/journey?section=${s.id}`))} />))}</div></Page>
  );
}

const TYPES: Record<string, string> = { WORDS: 'WORDS', EPISODE: 'EPISODES', TIP: 'TIPS', PHRASE_PACK: 'PHRASES', CHAT: 'CHATS', GUIDED_CHAT: 'GUIDED', WATCH_VIDEO: 'WATCH_VIDEO', FREE_SPEAKING: 'FREE_SPEAKING' };
/** Nothing changes before "Save" is pressed. */
export function JourneySettingsPage() {
  const back = useBack('/settings'), { data, error } = useLoad(() => backend.journey.getJourneyItemTypes(), []);
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const off = (x: { type: string; disabled: boolean }) => changed[x.type] ?? x.disabled, active = data?.filter((x) => !off(x)).length ?? 0;
  const save = async () => {
    for (const x of data!) if (off(x) !== x.disabled) await backend.journey.saveJourneyItemType(x.type, off(x));
    toast(t('screen.journey.settings.changes.saved')); back();
  };
  return (
    <Page back title={t('screen.settings.journey.settings')}>
      {!data ? <Loading error={error} /> : <><p className="muted row" style={{ marginBottom: 16, gap: 12 }}><Icon name="ic_warning_grey_24" />{t('screen.journey.settings.hint', MIN_AVAILABLE_ITEM_TYPES)}</p>
        <div className="list">{data.map((x) => { const k = KINDS[TYPES[x.type] ?? ''], name = x.type === 'WORDS' ? t('content.kind.settings.words') : k?.label() ?? x.type; return (
          <label key={x.type} className="item" style={{ color: k?.color }}>{k && <Icon name={k.icon} />}<span className="grow strong">{name}</span>
            <input type="checkbox" className="switch" checked={!off(x)} onChange={() => {
              if (!off(x) && active <= MIN_AVAILABLE_ITEM_TYPES) toast(t('screen.journey.settings.alert.text', MIN_AVAILABLE_ITEM_TYPES)); else setChanged({ ...changed, [x.type]: !off(x) });
            }} /></label>); })}</div>
        <div className="bottom"><button className="btn block" onClick={() => void save().catch(console.error)}>{t('common.save')}</button></div></>}
    </Page>
  );
}

/** Port of UnitCompletedActivity: the unit, the section when it was the last unit, the new awards and the next ones. */
export function UnitCompletedPage() {
  const navigate = useNavigate();
  const done = useLocation().state as UnitCompleted | null;
  const { data, error } = useLoad(() => backend.progress.takeAwards(), []);
  const [index, setIndex] = useState(0);
  const x = useRef<number | null>(null);
  const close = () => navigate('/journey', { replace: true });
  useEffect(() => { if (!done) close(); else effect('success.mp3'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!done || !data) return <Page fill><Loading error={error} /></Page>;
  const s = done.section;
  const pages = [
    <div className="award" key="unit"><img src="/img/unit_completed.webp" alt="" width={190} /><h1 className="shine">{t('screen.unit.completed.header.label')}</h1><Palms><b style={{ fontSize: 64, lineHeight: 1 }}>{done.units}</b></Palms><p style={{ maxWidth: 180 }}>{t('screen.unit.completed.header.description')}</p></div>,
    ...(s ? [<div className="award" key="section"><div className="section-card done" style={{ '--s': sectionColor(s.position) } as React.CSSProperties}><i className="corner">✓</i>
      <h1 style={{ color: 'var(--s)' }}>{s.name}</h1><h2>{t('screen.section.completed.header.completed')}</h2>{resolveMedia(s.image) && <Pic src={s.image} style={{ width: 180, height: 180, background: 'none', margin: '16px auto' }} />}<span>{t('common.plural.lessons', s.lessons)}</span></div></div>] : []),
    ...data.completed.map((a) => <Award key={`${a.type}${a.level}`} a={a} />),
    ...(data.inProgress.length ? [<AwardProgress key="progress" list={data.inProgress} />] : []),
  ];
  const last = index === pages.length - 1, go = (n: number) => setIndex(Math.max(0, Math.min(pages.length - 1, n)));
  return (
    <Page fill right={<button className="icon-btn" aria-label={t('screen.practice.modal.exit.button.close')} onClick={close}><Icon name="ic_close" /></button>}>
      <div className="grow center" style={{ display: 'grid', placeItems: 'center' }} onPointerDown={(e) => { x.current = e.clientX; }} onPointerUp={(e) => { const d = e.clientX - (x.current ?? e.clientX); if (Math.abs(d) > 60) go(index + (d < 0 ? 1 : -1)); }}>{pages[index]}</div>
      <div className="bottom">{pages.length > 1 && <div className="dots" aria-label={`${index + 1}/${pages.length}`}>{pages.map((p, i) => <i key={p.key} className={i === index ? 'on' : ''} />)}</div>}
        <button className="btn block" autoFocus onClick={() => (last ? close() : go(index + 1))}>{t(last ? 'screen.practice.modal.exit.button.close' : 'screen.practice.guide.control.next')}</button></div>
    </Page>
  );
}
