/** What the conversations share: reading chats, AI Guided Chat and AI Speaking. Port of the view holders and components of the chatpractice module. */
import type { GrammarResult } from '@lolaspeak/data';
import { play, setRate, stopPlaying, voiceUrl } from '@lolaspeak/speech';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from './i18n.ts';
import { AddWordsButton } from './screens/collections.tsx';
import { playRecording, Replay } from './screens/pronunciation.tsx';
import { settings, updateSettings, useSettings } from './settings.ts';
import { Icon, Pic, SayButton, sayText, usePlaying } from './ui.tsx';

/** GuidedSpeakingConfig */
export const sameMeaning = (g: GrammarResult) => (g.similarity ?? 0) >= 0.5;

/** Bars like those of a recording: they stand for a text that should only be heard. */
function Wave({ text, on, label, onClick }: { text: string; on: boolean; label: string; onClick: () => void }) {
  return (
    <button className={`wave-text${on ? ' on' : ''}`} aria-label={label} onClick={onClick}><svg viewBox="0 0 208 28" aria-hidden>{Array.from({ length: 35 }, (_, i) => {
      const height = 4 + (text.charCodeAt((i * 7) % text.length) * (i + 5)) % 22; // the same text has the same picture
      return <rect key={i} x={i * 6} y={14 - height / 2} width={3} height={height} rx={1.5} style={{ animationDelay: `${(i % 7) * 90}ms` }} />;
    })}</svg></button>);
}
/** A line of the partner. With `onPlay` it is said by the large picture. */
export function PartnerLine({ text, voice, cover, onPlay }: { text: string; voice: string; cover?: string | null; onPlay?: () => void }) {
  const { chatAudioOnly } = useSettings(), key = `say|${voice}|${text}`, on = usePlaying() === key, label = t('screen.watch.header.play');
  const say = onPlay ?? (() => { if (on) stopPlaying(); else void sayText(text, { voice, key }); });
  return (
    <div className="line"><button aria-hidden tabIndex={-1} onClick={say}><Pic src={cover} icon="ic_journey_chats_32" className="avatar" /></button>
      <div className="bubble">{chatAudioOnly ? <Wave text={text} on={on} label={label} onClick={say} /> : text}
        <div className="tools">{onPlay ? <button className="icon-btn" aria-label={label} title={label} onClick={say}><Icon name="ic_sound" /></button> : <><SayButton text={text} voice={voice} /><SayButton text={text} voice={voice} slow label={t('video.hint.slow.down')} /></>}
          <AddWordsButton text={text} /></div></div></div>);
}
/** A line of the learner. `words`: what goes into a collection. */
export function MyLine({ text, words, audio, onGrammar, children }: { text: string; words: string; audio: string | null; onGrammar?: (() => void) | undefined; children: ReactNode }) {
  const { chatAudioOnly } = useSettings(), key = `rec|${audio}`, on = usePlaying() === key, label = t('chats.conversation.free.speaking.grammar.details.header');
  return (
    <div className="bubble me">{chatAudioOnly && audio && text ? <Wave text={text} on={on} label={t('screen.pronunciation.tooltips.listen.record.tooltip')} onClick={() => (on ? stopPlaying() : void playRecording(audio, key))} /> : children}
      <div className="tools">{audio && <Replay path={audio} />}<AddWordsButton text={words} />
        {onGrammar && <button className="icon-btn" aria-label={label} title={label} onClick={onGrammar}><Icon name="glasses" /></button>}</div></div>);
}
/** The dots while the partner writes. */
export const Messaging = ({ name, text }: { name?: string | undefined; text?: string | undefined }) => <span className="messaging"><span className="typing"><i /><i /><i /></span>{name ? t('screen.chats.topic.partner.messaging', name) : text}</span>;

export interface TimedWord { start: number; end: number; word: string }
const plain = (word: string) => word.toLowerCase().replace(/[.,:;?!]/g, '');
/** The words that were said so far, in pieces of two lines. */
function subtitles(text: string, timed: TimedWord[]): (seconds: number) => string {
  const words = text.trim().split(/\s+/), pieces: number[] = []; // the first word of the piece in which a word is
  let from = 0, length = 0;
  words.forEach((w, i) => { if (i > from && length + w.length > 48) { from = i; length = 0; } length += w.length + 1; pieces.push(from); });
  let at = -1;
  const places = timed.map((x) => { const i = words.findIndex((w, j) => j > at && j < at + 5 && plain(w) === plain(x.word)); if (i >= 0) at = i; return at; });
  return (seconds) => { const last = timed.findLastIndex((x) => x.start <= seconds), i = last < 0 ? -1 : places[last]!; return i < 0 ? '' : words.slice(pieces[i], i + 1).join(' '); };
}
const SLOW = 0.75; // ChatMessagePlaybackSpeed
/** The partner says a line: a large round picture, and the words as they are said. Port of RoundMediaPlayer. `key` it by the line. */
export function Speaker({ text, timed, voice, cover, name, onEnd }: { text: string; timed: TimedWord[]; voice: string; cover?: string | null; name: string; onEnd: () => void }) {
  const { chatSlow, chatAudioOnly } = useSettings();
  const [said, setSaid] = useState<string | null>(null), box = useRef<HTMLDivElement>(null);
  const end = useRef(onEnd); end.current = onEnd;
  const over = useRef(false), finish = useRef(() => { if (over.current) return; over.current = true; stopPlaying(); end.current(); });
  useEffect(() => {
    over.current = false;
    box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const words = subtitles(text, timed), last = timed.at(-1)?.end ?? 0; // the times are those of the recorded voice: they are stretched to the length of this one
    void play(voiceUrl(text, voice), { key: 'line', rate: settings().chatSlow ? SLOW : 1, onTime: (now, length) => setSaid(length > 0 ? words(now * last / length) : '') }).then(async () => {
      while (document.hidden && !over.current) await new Promise((r) => setTimeout(r, 300)); // it goes on when the learner is back
      finish.current();
    });
    return () => { over.current = true; stopPlaying(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="speaker" ref={box}>
      <div className={`face${said === null ? '' : ' loud'}`}><Pic src={cover} icon="ic_journey_chats_32" size={72} />
        <button className="icon-btn speed" aria-pressed={chatSlow} aria-label={t('video.hint.slow.down')} title={t('video.hint.slow.down')} onClick={() => { updateSettings({ chatSlow: !chatSlow }); setRate(chatSlow ? 1 : SLOW); }}><Icon name={chatSlow ? 'ic_chats_speed_slow' : 'ic_chats_speed_normal'} size={48} /></button>
        <button className="icon-btn shut" aria-label={t('common.skip')} title={t('common.skip')} onClick={() => finish.current()}><Icon name="ic_close" size={20} /></button></div>
      <p className="subtitles">{said === null ? <Messaging name={name} /> : !chatAudioOnly && said}</p></div>);
}

/** The button of the header: the lines are only heard. */
export function VoiceOnly() {
  const { chatAudioOnly: on } = useSettings();
  return <button className="icon-btn" aria-pressed={on} aria-label={t('web.voice_only')} title={t('web.voice_only')} onClick={() => updateSettings({ chatAudioOnly: !on })}><Icon name="wave" color={on ? 'var(--brand)' : undefined} /></button>;
}
export const Stars = ({ total, done, size = 22 }: { total: number; done: number; size?: number }) => <span className="stars" role="img" aria-label={t('screen.chats.free.speaking.goals.completed', done, total)}>{Array.from({ length: total }, (_, i) => <span key={i} className={i < done ? 'on' : ''}><Icon name="star" size={size} /></span>)}</span>;
/** Tells that a goal was reached and goes away by itself. Port of TaskCompletedNotificationView. */
export function GoalDone({ text, onClose }: { text: string; onClose: () => void }) {
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => { const timer = setTimeout(() => close.current(), 5000); return () => clearTimeout(timer); }, []);
  return <button className="goal" onClick={onClose}><Icon name="star" color="var(--yellow)" size={28} /><span role="status"><b>{t('chats.conversation.free.speaking.goals.popup.header')}</b><br /><span className="muted">{text}</span></span></button>;
}
/** The half ring of a total. */
export function Arc({ value, children }: { value: number; children: ReactNode }) {
  return (
    <div className="arc"><svg viewBox="0 0 240 128" aria-hidden><defs><linearGradient id="arc"><stop stopColor="#d7ff19" /><stop offset=".5" stopColor="#9aff97" /><stop offset="1" stopColor="#56aeff" /></linearGradient></defs>
      <path d="M12 120a108 108 0 0 1 216 0" stroke="#ffffff1c" /><path d="M12 120a108 108 0 0 1 216 0" stroke="url(#arc)" pathLength={100} strokeDasharray={`${Math.max(0, Math.min(1, value)) * 100} 200`} opacity={value > 0 ? 1 : 0} /></svg><div>{children}</div></div>);
}
