/** The Journey tab: the path of units and items. Port of JourneyFragment, JourneyInteractor and JourneyItemsAdapter. */
import { journeyChatDifficulty, type Journey, type JourneyItem } from '@lolaspeak/data';
import { contentUrl, resolveMedia } from '@lolaspeak/platform';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams, type NavigateFunction } from 'react-router-dom';
import { backend } from '../backend.ts';
import { t } from '../i18n.ts';
import { after } from '../after.ts';
import { Icon, Loading, Page, Pic, toast, useBack, useLoad } from '../ui.tsx';
import { News } from './awards.tsx';
import { kindOf, sectionColor } from './kinds.ts';

export interface UnitCompleted { units: number; section: { name: string; position: number; image: string | null; lessons: number } | null }
/** What the Journey showed when a practice was opened from it. It is compared with the Journey after the practice.
 *  Kept for the browser tab, because a phone may load the page again in the middle of a practice. */
interface Before { opened: JourneyItem; current?: number | undefined; unit?: number | undefined; section: NonNullable<UnitCompleted['section']> & { id: number } }
const BEFORE = 'lola.journey';
const readBefore = (): Before | null => JSON.parse(sessionStorage.getItem(BEFORE) ?? 'null') as Before | null;

const itemsOf = (j: Pick<Journey, 'section'>) => j.section.units.flatMap((u) => u.items);
const currentOf = (j: Pick<Journey, 'section'>) => itemsOf(j).find((i) => i.state === 'CURRENT');

/** Port of JourneyInteractor.openJourneyItem. */
async function openJourneyItem(item: JourneyItem, navigate: NavigateFunction): Promise<void> {
  const j = `journey=${item.itemId}`;
  switch (item.type) {
    case 'WORDS': navigate(item.started ? `/words/practice?${j}&type=WORDS` : `/words/learn?${j}`); break;
    case 'WORDS_IN_PROGRESS': navigate(`/words/practice?${j}&type=WORDS_IN_PROGRESS`); break;
    case 'EPISODES': navigate(`/episode/${item.id}/practice?${j}&unit=${item.unitId}${item.isLoscarMode ? '&loscar=1' : ''}${item.useReadAndSpeakMode ? '&read=1' : ''}${item.improveEpisodesPronunciation ? '&improve=1' : ''}`); break;
    case 'PHRASES': navigate(`/pronunciation/pack/${item.id}?${j}`); break;
    case 'CHATS': navigate(`/chat/${item.id}/${journeyChatDifficulty(item)}?${j}`); break;
    case 'FREE_SPEAKING': navigate(`/tutor/${item.id}?${j}`); break;
    // as on Android these are done when they are opened
    case 'TIPS': await backend.journey.completeJourneyItem(item.itemId); navigate(`/episode/${item.id}/tips?${j}`); break;
    case 'WATCH_VIDEO': await backend.journey.completeJourneyItem(item.itemId); navigate(`/watch/${item.id}?${j}`); break;
  }
}

/** For the practice screens: the Journey item they were opened from, closing it when the practice is passed, and the way back (`home`: see useBack). */
export function useJourneyItem(home?: string) {
  const [params] = useSearchParams(), navigate = useNavigate(), back = useBack(home);
  const id = Number(params.get('journey')) || null;
  return {
    id, unitId: Number(params.get('unit')) || null,
    finish: async () => { if (id) await backend.journey.completeJourneyItemIfFinished(id); },
    complete: async () => { if (id) await backend.journey.completeJourneyItem(id); },
    leave: useCallback(() => { if (id) navigate('/journey', { replace: true }); else back(); }, [id, navigate, back]),
  };
}

export function JourneyPage() {
  const navigate = useNavigate(), { key } = useLocation();
  const [params] = useSearchParams();
  const section = Number(params.get('section')) || undefined;
  const { data, error, reload } = useLoad(async () => {
    const last = readBefore();
    if (last) await backend.journey.completeJourneyItemIfFinished(last.opened.itemId); // the browser's "back" may have ended the practice
    return backend.journey.getJourney(section);
  }, [section]);
  const current = useRef<HTMLDivElement>(null);
  const [news, setNews] = useState(false);
  useEffect(() => {
    if (!data) return;
    const last = readBefore(), now = currentOf(data);
    sessionStorage.removeItem(BEFORE);
    if (last && last.current !== now?.itemId) {
      after.rate = last.opened; // asked after the pages of a completed unit
      const sectionDone = last.section.id !== data.section.id || !now;
      if (last.unit !== now?.unitId) {
        const state: UnitCompleted = { units: data.unitsPassedCount, section: sectionDone ? last.section : null };
        navigate('/journey/unit-completed', { state });
        return;
      }
    }
    setNews(true);
  }, [data, navigate]);
  // also when the tab is pressed again
  useEffect(() => { if (data) current.current?.scrollIntoView({ block: 'center' }); }, [data, key]);
  if (!data) return <Page title={t('screen.journey.header')}><Loading error={error} /></Page>;
  const items = itemsOf(data), done = !currentOf(data), color = sectionColor(data.section.position);
  const open = (item: JourneyItem) => {
    if (item.state === 'FUTURE') { toast(t('screen.journey.locked.content.hint.text')); return; }
    const now = currentOf(data), { id, name, position, image } = data.section;
    sessionStorage.setItem(BEFORE, JSON.stringify({ opened: item, current: now?.itemId, unit: now?.unitId, section: { id, name, position, image, lessons: items.length } } satisfies Before));
    void openJourneyItem(item, navigate);
  };
  return (
    <Page title={data.section.name} right={<>
      <Link to="/profile?streak=1" className="chip" aria-label={`${t('achievements.streak.power.title')}: ${data.streaksCount}`} style={{ textDecoration: 'none' }}><Icon name="ic_flame_40" size={22} style={{ filter: data.streakActivated ? undefined : 'grayscale(1)' }} />{data.streaksCount}</Link>
      <Link to="/profile" className="icon-btn" aria-label={t('screen.profile.header')}><Icon name="ic_profile" /></Link>
      <Link to="/journey/sections" className="chip" style={{ textDecoration: 'none' }}>{t('common.all')}<Icon name="ic_list" /></Link>
    </>}>
      <div className="trail" style={{ '--s': color } as React.CSSProperties}>
        {data.section.units.map((u, i) => (
          <div key={u.id}>
            <h2 className={`unit${u.items.every((x) => x.state === 'FUTURE') ? ' locked' : ''}`}><i>{i + 1}</i><span>{u.name}</span></h2>
            {u.items.map((item) => (item.state === 'CURRENT'
              ? <Now key={item.itemId + item.type} item={item} first={i === 0 && data.section.position === 1 && item === u.items[0]} boxRef={current} onStart={() => open(item)} />
              : <Step key={item.itemId + item.type} item={item} onOpen={() => open(item)} />))}
          </div>
        ))}
        {items.length === 0 && <div className="center col" style={{ alignItems: 'center', padding: '40px 0' }}><p className="muted">{t('screen.journey.settings.no.lessons')}</p><Link className="btn second" to="/journey/settings"><Icon name="ic_setting" />{t('screen.journey.settings.change.filter')}</Link></div>}
        {data.next && <SectionCard name={data.next.name} position={data.next.position} image={data.next.image} lessons={data.next.numberOfItems} description={data.next.description} locked={!done}
          onClick={() => { if (done) navigate(`/journey?section=${data.next!.id}`); else toast(t('screen.journey.locked.content.hint.text')); }} />}
        <Link className="btn second" style={{ margin: '16px auto 0', display: 'flex', width: 'fit-content' }} to="/journey/sections"><Icon name="ic_list" />{t('screen.journey.view.all.sections')}</Link>
      </div>
      {news && <News onRated={(changed) => { setNews(false); if (changed) reload(); }} />}
    </Page>
  );
}

function Step({ item, onOpen }: { item: JourneyItem; onOpen: () => void }) {
  const k = kindOf(item);
  return (
    <button className={`step ${item.state} ${item.type}`} onClick={onOpen}><span className="disc"><Icon name={k.icon} size={32} />{item.state === 'COMPLETED' && <Icon name="ic_tick_in_green_circle_32" size={24} style={{ position: 'absolute', right: -4, bottom: -4 }} />}</span>
      <span>{k.label()}</span></button>);
}
/** The current item is a large card with its picture or film. */
function Now({ item, first, boxRef, onStart }: { item: JourneyItem; first: boolean; boxRef: React.Ref<HTMLDivElement>; onStart: () => void }) {
  const k = kindOf(item);
  const film = item.type === 'PHRASES' ? 'pronunciation_cover_video' : item.type.startsWith('WORDS') ? 'words_cover_video' : null;
  const picture = [item.largePreviewImage, item.coverImage].find((x) => resolveMedia(x));
  return (
    <div className={`now ${item.type}`} ref={boxRef} style={{ '--c': k.color } as React.CSSProperties}>
      <button className="picture" onClick={onStart} aria-label={k.label()}>
        {film ? <video src={contentUrl(`video/${film}.mp4`)} autoPlay loop muted playsInline /> : <Pic src={picture} icon={k.icon} size={96} />}
        <span className="kind"><Icon name={k.icon} color={k.color} />{k.label()}</span>
        {first && <span className="stars"><b>★★★★★</b>{t('screen.journey.first.item.completions')}</span>}
      </button>
      <button className="btn block" onClick={onStart}>{t('personalizing.button.start')}</button></div>);
}
export function SectionCard({ name, position, image, lessons, description, locked, completed, progress, onClick, cardRef }: { name: string; position: number; image: string | null; lessons: number; description: string | null; locked?: boolean; completed?: boolean; progress?: number; onClick: () => void; cardRef?: React.Ref<HTMLButtonElement> }) {
  return (
    <button ref={cardRef} className={`section-card${locked ? ' locked' : ''}`} style={{ '--s': sectionColor(position) } as React.CSSProperties} onClick={onClick}>
      {completed && <i className="corner">✓</i>}
      <span className="row" style={{ gap: 16 }}><span className="grow"><b className="name">{name}</b><span className="small">{t('common.plural.lessons', lessons)}</span></span>{resolveMedia(image) && <Pic src={image} style={{ width: 110, height: 110, background: 'none', flex: 'none' }} />}</span>
      <span className="muted small">{description}</span>
      {progress !== undefined && <span className="bar"><i style={{ width: `${progress * 100}%`, background: 'var(--s)' }} /></span>}</button>);
}
