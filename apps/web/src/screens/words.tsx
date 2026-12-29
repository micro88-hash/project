/** The Words tab: progress, collections, lists and choosing new words. Ports the modules words, wordslist and wordstolearn. */
import type { UserPack, Word, WordRow, WordsKind, WordsPack, WordsSort } from '@lolaspeak/data';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { language, t } from '../i18n.ts';
import { ReportButton } from '../report.tsx';
import { updateSettings, useSettings } from '../settings.ts';
import { Tour } from '../tour.tsx';
import { Confirm, Icon, Loading, Page, Pic, ProfileLink, SayButton, Section, Segments, Sheet, useLoad, useStopSound } from '../ui.tsx';
import { News } from './awards.tsx';
import { PackEditor } from './collections.tsx';
import { useJourneyItem } from './journey.tsx';

export function WordsPage() {
  const navigate = useNavigate();
  const { data, error, reload } = useLoad(() => backend.words.getWordsData(), []);
  const [creating, setCreating] = useState(false), [counting, setCounting] = useState(false);
  const [text, setText] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const found = useLoad(() => (text.trim() ? backend.words.searchWords(text.trim()) : Promise.resolve([])), [text]);
  if (!data) return <Page title={t('screen.words.header')}><Loading error={error} /></Page>;
  const counter = (id: string, n: number, today: number, label: string, color: string) => (
    <Link to={`/words/list/${id}`} id={id} className="card grow center"><p>{label}</p><h1 style={{ fontSize: 34 }}>{n}</h1><p className="small" style={{ color }}>+{today} <span className="muted">{t('level.check.result.today')}</span></p></Link>);
  const add = <button className="icon-btn" aria-label={t('words.collections.adding.collection.new.header')} onClick={() => setCreating(true)}><Icon name="ic_plus_gradient_32" size={32} /></button>;
  return (
    <Page title={t('screen.words.header')} right={<ProfileLink />}>
      <input className="input" type="search" placeholder={t('web.search.words')} aria-label={t('web.search.words')} value={text} onChange={(e) => setText(e.target.value)} />
      {text.trim() ? <div style={{ marginTop: 16 }}>{found.data?.length === 0 ? <p className="muted center">{t('words.collections.adding.word.no.result')}</p> : <WordItems words={found.data ?? []} onOpen={setOpen} />}</div> : <>
        <div className="row" style={{ marginTop: 16, alignItems: 'stretch' }}>
          {counter('COMPLETED', data.completed, data.todayCompleted, t('screen.words.progress.amount.learned'), 'var(--green)')}
          {counter('IN_PROGRESS', data.inProgress, data.todayInProgress, t('screen.words.progress.amount.inProgress'), 'var(--yellow)')}
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          <button id="words-count" className="btn second" style={{ padding: 0, width: 56, minHeight: 56, borderRadius: 18, flex: 'none' }} title={t('web.word_goal')} aria-label={`${t('web.word_goal')}: ${data.dailyGoal}`} onClick={() => setCounting(true)}><Icon name="ic_setting" /></button>
          <button id="words-start" className="btn grow" style={{ minHeight: 56 }} onClick={() => navigate('/words/learn')}>{t('personalizing.button.start')}</button>
        </div>
        <Section title={t('words.collections.header')} more={data.userPacks.length > 0 && <span className="row" style={{ gap: 4 }}><Link className="chip" style={{ textDecoration: 'none' }} to="/words/collections">{t('common.all')}<Icon name="ic_chevron_right" size={18} /></Link>{add}</span>}>
          <div className="scroll"><PackTile to="/words/list/FAVORITES" title={t('screen.favorites.title')} icon={<Icon name="ic_favorites_gradient_24" size={40} />} progress={data.favorites} />
            {data.userPacks.map((p) => <PackTile key={p.id} to={`/words/list/USER_PACKS/${p.id}`} title={p.title} icon={<span style={{ fontSize: 38 }}>{p.emoji || '📘'}</span>} progress={p.progress} />)}
            {data.userPacks.length === 0 && <button className="tile new" aria-label={t('words.collections.adding.collection.new.header')} onClick={() => setCreating(true)}><Icon name="ic_plus_gradient_48" size={48} /></button>}</div>
        </Section>
        {data.categories.map((c) => <Section key={c.id} title={c.title}><div className="scroll">{c.packs.map((p) => <PackTile key={p.id} to={`/words/list/PACKS/${p.id}`} title={p.title} cover={p.cover} level={p.englishLevel} progress={p.progress} />)}</div></Section>)}
        <Tour id="words" hints={[{ at: '#words-start', text: t('words.tooltip.first.entrance') }]} />
        <Tour id="words-progress" when={data.inProgress > 0} hints={[{ at: '#IN_PROGRESS', text: t('words.tooltip.in.progress.see.what.to.learn') }, { at: '#words-count', text: t('words.tooltip.in.progress.more.words') }]} />
        <Tour id="words-learned" when={data.completed > 0} hints={[{ at: '#COMPLETED', text: t('words.tooltip.learned.check') }]} />
      </>}
      {open !== null && <WordSheet id={open} onClose={() => { setOpen(null); reload(); }} />}
      {creating && <PackEditor onClose={() => setCreating(false)} onSaved={reload} />}
      {counting && <WordsCount now={data.dailyGoal} onClose={() => { setCounting(false); reload(); }} />}
      <News />
    </Page>
  );
}
/** How many new words one practice has (WordsCountModal). */
export function WordsCount({ now, onClose }: { now: number; onClose: () => void }) {
  const choices = [...new Set([2, 4, 8, 12, 16, now])].sort((a, b) => a - b);
  return <Sheet title={t('web.word_goal')} onClose={onClose}><div className="list" role="radiogroup" aria-label={t('web.word_goal')}>{choices.map((n) => <button key={n} role="radio" aria-checked={n === now} className="item" onClick={async () => { await backend.words.saveDailyWordsCount(n); onClose(); }}><span className="grow strong">{t('common.plural.words', n)}</span>{n === now && <Icon name="ic_green_tick_in_circle_24" />}</button>)}</div></Sheet>;
}
function PackTile({ to, title, cover, icon, level, progress: p }: { to: string; title: string; cover?: string | null; icon?: React.ReactNode; level?: string | null; progress: WordsPack['progress'] }) {
  const done = p.total > 0 && p.completed >= p.total;
  return (
    <Link className="tile" to={to}>{icon ? <div className="pic">{icon}</div> : <Pic src={cover} icon="ic_nav_words" />}{level && <span className="level">{level}</span>}
      <div className="cap">{title}<div className="row" style={{ marginTop: 8, gap: 8 }}><span className="bar two grow"><i style={{ width: `${p.total ? (p.completed + p.inProgress) / p.total * 100 : 0}%`, background: 'var(--yellow)' }} /><i style={{ width: `${p.total ? p.completed / p.total * 100 : 0}%`, background: 'var(--green)' }} /></span><span className="muted small">{done ? p.total : `${p.completed}/${p.total}`}</span></div></div></Link>);
}

/** How far a word is: a slice for each of the eight right answers. */
export function WordState({ w }: { w: WordRow }) {
  if (w.completed) return <Icon name="ic_green_tick_in_circle_24" size={28} />;
  const n = Math.max(0, Math.min(8, w.trainTotal - w.mistakeTotal));
  return w.started ? <span className="pie" role="img" aria-label={`${n}/8`} title={`${n}/8`} style={{ background: `conic-gradient(var(--brand) ${n * 45}deg, #ffffff1c 0)` }} /> : <span className="new-word">NEW</span>;
}
function WordItems({ words, onOpen, right }: { words: (Word | WordRow)[]; onOpen: (id: number) => void; right?: ((w: Word | WordRow) => React.ReactNode) | undefined }) {
  const [shown, setShown] = useState(100);
  useEffect(() => { // long lists grow while one scrolls
    const more = () => { if (innerHeight + scrollY > document.body.scrollHeight - 800) setShown((n) => (n < words.length ? n + 100 : n)); };
    addEventListener('scroll', more, { passive: true });
    return () => removeEventListener('scroll', more);
  }, [words.length]);
  return (
    <div className="list">{words.slice(0, shown).map((w) => (
      <div className="item" key={w.id}><SayButton text={w.word} audio={w.audio} /><button className="grow" onClick={() => onOpen(w.id)}><span className="strong">{w.word}</span> {w.cefrLevel && <span className="muted small">{w.cefrLevel}</span>}<br /><span className="muted small">{w.meaning}</span></button>
        {'completed' in w && <WordState w={w} />}{right?.(w)}</div>))}</div>);
}

/** One word: meaning, sentences, favorites and collections. */
export function WordSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, error, reload } = useLoad(() => Promise.all([backend.words.getWord(id), backend.words.getUserPacks()]), [id]);
  const [word, packs] = data ?? [];
  const toggle = async (p: UserPack) => { if (word!.packs.includes(p.id)) await backend.words.deleteWordFromCollection(p.id, id); else await backend.words.addWordToCollection(p.id, id); reload(); };
  return (
    <Sheet onClose={onClose}>{!word ? <Loading error={error} /> : <>
      <div className="row"><h1 className="grow">{word.word.word}</h1><SayButton text={word.word.word} audio={word.word.audio} /><SayButton text={word.word.word} slow label={t('video.hint.slow.down')} />
        <button className="icon-btn" aria-pressed={word.favorite} aria-label={t('screen.study.buddy.add.to.favorites')} onClick={async () => { await backend.words.setFavorite(id, !word.favorite); reload(); }}><Icon name={word.favorite ? 'ic_favorites_gradient_24' : 'ic_favorites_add_white_48'} color={word.favorite ? 'var(--brand)' : undefined} /></button></div>
      {word.word.transcription && <p className="ipa">{word.word.transcription}</p>}
      <p>{word.word.meaning}</p>{word.word.description !== word.word.meaning && <p className="muted">{word.word.description}</p>}
      <div className="list">{word.sentences.slice(0, 4).map((s) => <div className="item" key={s.text}><span className="grow">{s.text}{s.translation && <><br /><span className="muted small">{s.translation}</span></>}</span><SayButton text={s.text} /></div>)}</div>
      {packs!.length > 0 && <><h3>{t('words.collections.selector.header')}</h3><div className="row wrap">{packs!.map((p) => <button key={p.id} className={`chip${word.packs.includes(p.id) ? ' on' : ''}`} aria-pressed={word.packs.includes(p.id)} onClick={() => void toggle(p)}>{p.emoji} {p.title}</button>)}</div></>}
    </>}</Sheet>);
}

const SORTS: [WordsSort, () => string][] = [['az', () => t('screen.favorites.sort.letter.asc')], ['za', () => t('screen.favorites.sort.letter.desc')], ['default', () => t('screen.favorites.sort.newest')], ['oldest', () => t('screen.favorites.sort.oldest')]];
export function WordsListPage() {
  const { kind, packId } = useParams() as { kind: WordsKind; packId?: string };
  const navigate = useNavigate();
  useStopSound();
  const pack = packId ? Number(packId) : null, sort = useSettings().wordsSort, own = kind === 'FAVORITES' || kind === 'USER_PACKS';
  const { data, error, reload } = useLoad(() => backend.words.getWords(kind, pack, sort), [kind, pack, sort]);
  const [open, setOpen] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'menu' | 'edit' | 'delete' | 'sort' | null>(null);
  const title = data?.title || { FAVORITES: t('screen.favorites.title'), COMPLETED: t('screen.unspeakable.list.learned.header.title'), IN_PROGRESS: t('screen.unspeakable.list.inProgress.header.title'), PACKS: '', USER_PACKS: '' }[kind];
  const empty = { FAVORITES: t('screen.favorites.empty.clarification'), COMPLETED: t('screen.unspeakable.list.learned.empty.title'), IN_PROGRESS: t('screen.unspeakable.list.inProgress.empty.title'), PACKS: t('web.empty'), USER_PACKS: t('words.collections.empty.clarification') }[kind];
  const remove = async (w: Word | WordRow) => { if (pack) await backend.words.deleteWordFromCollection(pack, w.id); else await backend.words.setFavorite(w.id, false); reload(); };
  return (
    <Page fill back title={<>{data?.emoji} {title}</>} right={kind === 'USER_PACKS' && <button className="icon-btn" aria-label={t('common.settings')} onClick={() => setSheet('menu')}><Icon name="ic_menu_open" /></button>}>
      {!data ? <Loading error={error} /> : data.words.length === 0 ? <div className="muted center col" style={{ margin: 'auto', alignItems: 'center' }}><Icon name="ic_words_70" size={70} /><p>{empty}</p></div> : <>
        <div className="row between" style={{ marginBottom: 12 }}><span className="muted">{t('common.plural.words', data.words.length)}</span><button className="chip" onClick={() => setSheet('sort')}>{t('common.sort')}<Icon name="ic_sort" size={18} /></button></div>
        <WordItems words={data.words} onOpen={setOpen} right={own ? (w) => <button className="icon-btn" aria-label={`${t('common.remove')}: ${w.word}`} onClick={() => void remove(w)}><Icon name="ic_close" size={18} /></button> : undefined} />
        <div className="bottom"><button id="list-start" className="btn block" onClick={() => navigate(`/words/practice?kind=${kind}${pack ? `&pack=${pack}` : ''}`)}>{t('personalizing.button.start')}</button></div>
        {kind === 'IN_PROGRESS' && <Tour id="words-review" hints={[{ at: '#list-start', text: t('words.tooltip.in.progress.review') }]} />}</>}
      {open !== null && <WordSheet id={open} onClose={() => { setOpen(null); reload(); }} />}
      {sheet === 'sort' && <Sheet title={t('common.sort')} onClose={() => setSheet(null)}><div className="list" role="radiogroup">{SORTS.map(([s, label]) => <button key={s} role="radio" aria-checked={s === sort} className="item" onClick={() => { updateSettings({ wordsSort: s }); setSheet(null); }}><span className="grow strong">{label()}</span>{s === sort && <Icon name="ic_green_tick_in_circle_24" />}</button>)}</div></Sheet>}
      {sheet === 'menu' && <Sheet onClose={() => setSheet(null)}><div className="list"><button className="item" onClick={() => setSheet('edit')}><Icon name="ic_edit_white_24" />{t('words.collections.adding.collection.edit.header')}</button><button className="item bad" onClick={() => setSheet('delete')}><Icon name="ic_delete_white_24" />{t('words.collections.adding.collection.remove')}</button></div></Sheet>}
      {sheet === 'edit' && data && <PackEditor pack={{ id: pack!, title: data.title, emoji: data.emoji }} onClose={() => setSheet(null)} onSaved={reload} />}
      {sheet === 'delete' && data && <Confirm danger title={t('words.collections.adding.collection.remove.with.name.title', data.title)} text={t('words.collections.adding.collection.remove.with.name.description', data.title)} yes={t('common.delete')}
        onClose={() => setSheet(null)} onYes={async () => { await backend.words.deleteCollection(pack!); navigate('/words', { replace: true }); }} />}
      <News />
    </Page>);
}

/** Port of WordsToLearnInteractor: learn or skip words until there are enough for one practice. */
export function WordsToLearnPage() {
  const navigate = useNavigate(), [params] = useSearchParams();
  const journey = useJourneyItem();
  useStopSound();
  const { data, error } = useLoad(() => Promise.all([backend.words.getWordsToLearn(undefined, Number(params.get('word')) || undefined), backend.words.getDailyWordsCount()]), []);
  const [more, setMore] = useState<Word[]>([]), [none, setNone] = useState(false);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<Word[]>([]);
  const words = useMemo(() => [...(data?.[0] ?? []), ...more], [data, more]);
  const goal = data?.[1] ?? 0, word = words[index];
  const start = async (list: Word[]) => {
    const ids = list.map((w) => w.id);
    if (journey.id) {
      await backend.words.startJourneyWords(journey.id, ids); await backend.journey.markStarted(journey.id);
      navigate(`/words/practice?journey=${journey.id}&type=WORDS`, { replace: true });
    } else navigate(`/words/practice?words=${ids.join(',')}`, { replace: true });
  };
  const answer = async (learn: boolean) => {
    if (!word) return;
    const list = learn ? [...chosen, word] : chosen;
    setChosen(list);
    await backend.words.saveSelectedWords([{ id: word.id, skipped: !learn }]);
    if (list.length >= goal) { await start(list); return; }
    if (index + 1 >= words.length) { // the chosen and skipped words do not come again
      const next = await backend.words.getWordsToLearn();
      if (!next.length) { setNone(true); return; }
      setMore((x) => [...x, ...next]);
    }
    setIndex(index + 1);
  };
  /** Every word of the library was chosen or skipped. */
  const goOn = async () => {
    if (chosen.length) { await start(chosen); return; }
    await journey.complete();
    navigate('/words/practice?kind=COMPLETED', { replace: true });
  };
  if (data && (none || !word)) {
    return (
      <Page fill back title={t('content.kind.new.words')}><div className="center col" style={{ margin: 'auto', alignItems: 'center', maxWidth: 420 }}><Icon name="ic_book_with_tick" size={64} /><h1>{t('screen.select.words.congrats.title')}</h1><p>{t('screen.select.words.congrats.subtitle.1')}</p><p>{t('screen.select.words.congrats.subtitle.2')}</p></div>
        <div className="bottom"><button className="btn block" onClick={() => void goOn()}>{t('common.continue')}</button></div></Page>);
  }
  return (
    <Page fill back title={t('content.kind.new.words')} right={data && <><ReportButton where="WORDS_TO_LEARN" what={() => word?.word ?? ''} /><span id="learn-count"><b>{chosen.length}</b><span className="muted">/{goal}</span></span></>}>
      {!data || !word ? <Loading error={error} /> : <>
        <Segments total={goal} done={chosen.length} />
        <LearnCard key={word.id} word={word} />
        <div className="bottom"><div className="row" id="learn-buttons"><button className="btn second grow" onClick={() => void answer(false)}>{t('screen.select.words.skip.button.title')}</button><button className="btn grow" onClick={() => void answer(true)}>{t('screen.select.words.learn.button.title')}</button></div></div>
        <Tour id="words-learn" hints={[{ at: '.mask', text: t(language() === 'en' ? 'words.tooltip.words.selector.meaning' : 'words.tooltip.words.selector.translation') }, { at: '#learn-buttons', text: t('words.tooltip.words.selector.skip.or.learn') }, { at: '#learn-count', text: t('words.tooltip.words.selector.add.words') }]} /></>}
    </Page>);
}
/** The meaning is hidden until it is pressed: the learner thinks first. */
function LearnCard({ word }: { word: Word }) {
  const [seen, setSeen] = useState(false);
  return (
    <div className="card center col" style={{ margin: 'auto 0', padding: '48px 20px', alignItems: 'center' }}>
      {word.cefrLevel && <span className="chip">{word.cefrLevel}</span>}<h1 style={{ fontSize: 36 }}>{word.word}</h1><SayButton text={word.word} audio={word.audio} size={32} />
      <button className={`mask${seen ? ' seen' : ''}`} aria-label={seen ? undefined : t('words.tooltip.words.selector.meaning')} disabled={seen} onClick={() => setSeen(true)}><span aria-hidden={!seen}>{word.meaning}</span></button></div>);
}
