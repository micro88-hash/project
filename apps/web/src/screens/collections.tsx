/** The learner's own collections of words, and adding the words of a sentence to one of them. Ports wordscollectionlist, wordscollectiondata and favoritesadd. */
import type { UserPack } from '@lolaspeak/data';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { backend } from '../backend.ts';
import { t } from '../i18n.ts';
import { Icon, Loading, Page, SayButton, Sheet, toast, useLoad } from '../ui.tsx';

const EMOJI = '😊 📘 📚 ✏️ 🎓 💡 🧠 🗣️ 💬 ❤️ ⭐ 🔥 ✨ 🎯 🏆 🚀 ✈️ 🌍 🗺️ 🏖️ ⛰️ 🏠 🏙️ 🚗 🚲 🚆 💼 💻 📱 📅 💰 🛒 👗 👟 💄 💊 🏥 ⚽ 🏀 🎾 🏊 🧘 🎵 🎸 🎬 📷 🎨 🎮 🎲 🎂 🍔 🍕 🍎 🥗 🍣 ☕ 🍷 🐶 🐱 🦁 🌿 🌸 🌧️ ☀️'.split(' ');

/** A new collection, or another name for one. `onSaved` gets the id. */
export function PackEditor({ pack, onClose, onSaved }: { pack?: { id: number; title: string; emoji: string | null } | undefined; onClose: () => void; onSaved?: (id: number) => void }) {
  const [title, setTitle] = useState(pack?.title ?? ''), [emoji, setEmoji] = useState(pack?.emoji || EMOJI[0]!), [choosing, setChoosing] = useState(false);
  const save = async () => {
    const name = title.trim(); let id = pack?.id;
    if (id === undefined) id = await backend.words.createWordsUserPack(name, emoji); else await backend.words.updateWordsUserPack(id, name, emoji);
    onClose(); onSaved?.(id);
  };
  return (
    <Sheet title={t(pack ? 'words.collections.adding.collection.edit.header' : 'words.collections.adding.collection.new.header')} onClose={onClose}>
      <form className="col" onSubmit={(e) => { e.preventDefault(); if (title.trim()) void save(); }}>
        <div className="row"><button type="button" className="chip" aria-expanded={choosing} aria-label={emoji} style={{ fontSize: 32, padding: '8px 14px' }} onClick={() => setChoosing(!choosing)}>{emoji}</button>
          <input className="input" autoFocus maxLength={60} placeholder={t('words.collections.adding.collection.placeholder')} aria-label={t('words.collections.adding.collection.placeholder')} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        {choosing && <div className="emoji">{EMOJI.map((e) => <button type="button" key={e} aria-pressed={e === emoji} onClick={() => { setEmoji(e); setChoosing(false); }}>{e}</button>)}</div>}
        <button className="btn block" disabled={!title.trim()}>{t(pack ? 'common.save' : 'common.create')}</button></form></Sheet>);
}

/** A tile for a new collection, the favorites and every collection. */
function Tiles({ packs, onNew, onOpen }: { packs: UserPack[]; onNew: () => void; onOpen: (pack: UserPack | null) => void }) {
  return (
    <div className="collections"><button className="new" onClick={onNew}><Icon name="ic_plus_gradient_24" size={24} />{t('words.collections.selector.add.new')}</button>
      <button onClick={() => onOpen(null)}><Icon name="ic_favorites_gradient_24" size={24} />{t('screen.favorites.title')}</button>
      {packs.map((p) => <button key={p.id} onClick={() => onOpen(p)}><span aria-hidden>{p.emoji || '📘'}</span>{p.title}</button>)}</div>);
}
export function CollectionsPage() {
  const navigate = useNavigate();
  const { data, error } = useLoad(() => backend.words.getUserPacks(), []);
  const [creating, setCreating] = useState(false);
  return (
    <Page back title={t('words.collections.header')}>{!data ? <Loading error={error} /> : <Tiles packs={data} onNew={() => setCreating(true)} onOpen={(p) => navigate(p ? `/words/list/USER_PACKS/${p.id}` : '/words/list/FAVORITES')} />}
      {creating && <PackEditor onClose={() => setCreating(false)} onSaved={(id) => navigate(`/words/list/USER_PACKS/${id}`)} />}</Page>);
}

/** The words of a sentence for a collection: first the collection, then the sentence with its words and a card for each. */
export function AddWords({ text, quick, onClose }: { text: string; /** One word: it is saved as soon as the collection is chosen. */ quick?: boolean | undefined; onClose: () => void }) {
  const { data, error, reload } = useLoad(() => Promise.all([backend.words.getUserPacks(), backend.words.sentenceToWords(text)]), [text]);
  const [pack, setPack] = useState<UserPack | null | undefined>(undefined), [creating, setCreating] = useState(false);
  const [added, setAdded] = useState<ReadonlySet<number>>(new Set()), [at, setAt] = useState(0);
  const words = useMemo(() => (data?.[1] ?? []).map((w, i) => ({ ...w, i })), [data]);
  const cards = words.filter((w) => w.entry), card = cards[at];
  useEffect(() => { if (pack === undefined) return; void backend.words.getCollectionWordIds(pack?.id ?? null).then((ids) => setAdded(new Set(ids))); }, [pack]);
  const put = async (p: UserPack | null) => { const { id, word } = cards[0]!.entry!; await (p ? backend.words.addWordToCollection(p.id, id) : backend.words.setFavorite(id, true)); toast(t('words.collections.adding.word.success', word)); onClose(); };
  if (creating) return <PackEditor onClose={() => setCreating(false)} onSaved={reload} />;
  if (!data) return <Sheet onClose={onClose}><Loading error={error} /></Sheet>;
  if (pack === undefined) return <Sheet title={t('words.collections.selector.header')} onClose={onClose}><Tiles packs={data[0]} onNew={() => setCreating(true)} onOpen={(p) => (quick && cards.length === 1 ? void put(p) : setPack(p))} /></Sheet>;
  const has = !!card && added.has(card.entry!.id);
  const toggle = async () => {
    const { id, word } = card!.entry!, next = new Set(added);
    if (pack) await (has ? backend.words.deleteWordFromCollection(pack.id, id) : backend.words.addWordToCollection(pack.id, id)); else await backend.words.setFavorite(id, !has);
    if (has) next.delete(id); else { next.add(id); toast(t('words.collections.adding.word.success', word)); }
    setAdded(next);
  };
  return (
    <Sheet onClose={onClose}><button className="chip" style={{ alignSelf: 'flex-start' }} onClick={() => setPack(undefined)}>{pack ? `${pack.emoji || '📘'} ${pack.title}` : <><Icon name="ic_favorites_gradient_24" size={18} />{t('screen.favorites.title')}</>}<Icon name="ic_chevron_right" size={16} /></button>
      <p className="phrase words">{words.map((w) => (w.entry ? <button key={w.i} className={w.i === card?.i ? 'on' : ''} onClick={() => setAt(cards.findIndex((x) => x.i === w.i))}>{w.word}</button> : <span key={w.i}>{w.word}</span>))}</p>
      {!card ? <p className="muted center">{t('words.collections.adding.word.no.result')}</p> : <>
        <div className="row"><button className="icon-btn" aria-label={t('common.back')} style={{ visibility: at > 0 ? 'visible' : 'hidden' }} onClick={() => setAt(at - 1)}><Icon name="ic_chevron_right" style={{ transform: 'scaleX(-1)' }} /></button>
          <div className={`card grow center col word-card${has ? ' added' : ''}`} style={{ alignItems: 'center' }}><h2>{card.entry!.word}</h2>{card.entry!.transcription && <span className="ipa">{card.entry!.transcription}</span>}<SayButton text={card.entry!.word} audio={card.entry!.audio} /><p className="muted">{card.entry!.meaning}</p></div>
          <button className="icon-btn" aria-label={t('screen.practice.guide.control.next')} style={{ visibility: at < cards.length - 1 ? 'visible' : 'hidden' }} onClick={() => setAt(at + 1)}><Icon name="ic_chevron_right" /></button></div>
        <button className={`btn block${has ? ' second' : ''}`} onClick={() => void toggle()}>{has ? <><Icon name="ic_delete_white_24" />{t('common.remove')}</> : <><Icon name="ic_favorites_add_button_black_24" color="var(--on-brand)" />{t('words.collections.add.to.collection')}</>}</button></>}</Sheet>);
}
/** The bookmark on phrases, messages and tips. */
export function AddWordsButton({ text, size = 24, quick, onOpen, onClose }: { text: string; size?: number; quick?: boolean; onOpen?: () => void; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return <><button className="icon-btn" aria-label={t('words.collections.add.to.collection')} title={t('words.collections.add.to.collection')} onClick={(e) => { e.stopPropagation(); onOpen?.(); setOpen(true); }}><Icon name="ic_favorites_add_white_48" size={size} /></button>{open && <AddWords text={text} quick={quick} onClose={() => { setOpen(false); onClose?.(); }} />}</>;
}
