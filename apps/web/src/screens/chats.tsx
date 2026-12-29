/** Reading chats and AI Guided Chat. Port of ChatPracticeInteractor with its reward pages (ReadingChatReward, GuidedSpeakingReward). */
import type { ChatDifficulty, ChatPhrase, GrammarResult, ReadingChatDetails } from '@lolaspeak/data';
import { saveRecording } from '@lolaspeak/platform';
import { cefr, checkSentence, effect, heardWords, partnerVoice, toWav, transcribe, voiceUrl, warmUp } from '@lolaspeak/speech';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { Arc, MyLine, PartnerLine, sameMeaning, Speaker, VoiceOnly, type TimedWord } from '../chat.tsx';
import { oneOf, t } from '../i18n.ts';
import { betterWords, Diff, GrammarSheet, right, wrongWords } from '../mistakes.tsx';
import { ReportButton } from '../report.tsx';
import { END_OF_SPEECH_MS, phraseTimeout, updateSettings } from '../settings.ts';
import { Answer, askMicrophone, flame, useSpeaking } from '../speaking.tsx';
import { Bar, Icon, Loading, Page, SayButton, ScoreRing, Segments, toast, useBottom, useFill, useLoad, usePracticeTime, useStopSound } from '../ui.tsx';
import { AddWordsButton } from './collections.tsx';
import { useJourneyItem } from './journey.tsx';

/** `pcm` is null when it was said too badly to be sent. */
interface Preview { pcm: Float32Array | null; text: string; quality: number; grammar: GrammarResult | null }
/** The next line of the learner, or the number of lines when all were said. */
const turnOf = (d: ReadingChatDetails) => { const i = d.phrases.findIndex((p) => p.info.isUserPhrase && !p.progress); return i < 0 ? d.phrases.length : i; };
const textOf = (p: ChatPhrase) => p.content.textSource ?? '';

export function ReadingChatPage() {
  const { id, difficulty } = useParams() as { id: string; difficulty: ChatDifficulty }, chatId = Number(id);
  const navigate = useNavigate(), journey = useJourneyItem('/chats'), { leave } = journey;
  usePracticeTime(); useStopSound();
  const guided = difficulty === 'GUIDED_SPEAKING';
  const { data, error, set } = useLoad<ReadingChatDetails>(() => backend.speak.getChatDetails(chatId, difficulty), [chatId, difficulty]);
  /** The lines on the page, and the one that the partner says in the large picture. */
  const [shown, setShown] = useState(0), [talking, setTalking] = useState<number | null>(null);
  /** A chat that was begun before: go on or start over. */
  const [ask, setAsk] = useState<'goOn' | 'again' | null>(null), [finished, setFinished] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null), [again, setAgain] = useState(false), [remembering, setRemembering] = useState(true);
  const [details, setDetails] = useState<{ said: string; grammar: GrammarResult; target: string } | null>(null);
  const misses = useRef(0), opened = useRef(false), sending = useRef(false);
  const voice = partnerVoice(data?.partner?.name), name = data?.partner?.name ?? '';

  /** The partner says its lines from `from` on, up to the next one of the learner. */
  const goOn = (d: ReadingChatDetails, from: number) => { const more = from < turnOf(d); setShown(more ? from + 1 : from); setTalking(more ? from : null); };
  useEffect(() => {
    if (!data || opened.current) return;
    opened.current = true;
    if (data.phrases.some((p) => p.progress)) { const at = turnOf(data); setShown(at); setAsk(at === data.phrases.length ? 'again' : 'goOn'); } else goOn(data, 0);
  }, [data]);
  useEffect(() => { void warmUp.speech().catch(console.error); if (guided) void warmUp.tutor().catch(console.error); }, [guided]);
  const replay = talking !== null && talking < shown - 1;
  useBottom([shown, talking, preview, ask], !replay);
  const phrase = data && talking === null && !ask ? data.phrases[shown] : undefined, target = phrase ? textOf(phrase) : ''; // the learner's turn
  useEffect(() => {
    if (!phrase) return;
    void askMicrophone();
    const next = data!.phrases[shown + 1];
    if (next && !next.info.isUserPhrase) void voiceUrl(textOf(next), voice).catch(console.error); // the answer is ready when the learner has spoken
  }, [phrase?.info.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (p: Preview) => {
    if (sending.current) return;
    sending.current = true;
    try {
      const audio = await saveRecording(`audio-files/local/chat/${difficulty}_${phrase!.info.id}.wav`, await toWav(p.pcm!));
      const fresh = await backend.speak.saveChatPhraseProgress({ phraseId: phrase!.info.id, difficulty, text: p.text, quality: p.quality, audio, pronunciation: null, grammar: p.grammar });
      misses.current = 0; setPreview(null); setAgain(false); setRemembering(true); set(fresh); goOn(fresh, shown + 1);
      if (turnOf(fresh) === fresh.phrases.length) await journey.finish();
    } catch (e) { console.error(e); toast(t('web.speech.failed')); } finally { sending.current = false; }
  };
  const speaking = useSpeaking(async (pcm) => {
    const text = await transcribe(pcm);
    let p: Preview;
    if (guided) {
      if (!text.trim()) { toast(t('web.nothing_heard')); setRemembering(true); return; }
      const grammar = await checkSentence(text, target, false, null, cefr(await backend.state.englishLevel())) as GrammarResult;
      p = { pcm, text, grammar, quality: (sameMeaning(grammar) ? 50 : 0) + (right(grammar) ? 50 : 0) };
    } else {
      const heard = heardWords(text, target), n = heard.filter(Boolean).length;
      p = { pcm, text, grammar: null, quality: n / Math.max(1, heard.length) * 100 };
      if (n * 2 < heard.length && misses.current < 2) { misses.current++; setAgain(true); p.pcm = null; }
    }
    setPreview(p);
    if (p.quality === 100) { flame(); await new Promise((r) => setTimeout(r, 750)); await send(p); }
  });
  const startOver = async () => {
    await backend.speak.deleteChat(chatId, difficulty);
    const fresh = await backend.speak.getChatDetails(chatId, difficulty);
    setFinished(false); setAsk(null); setPreview(null); setAgain(false); setRemembering(true); misses.current = 0; set(fresh); goOn(fresh, 0);
  };
  if (!data) return <Page back><Loading error={error} /></Page>;
  if (finished) {
    const mine = data.phrases.filter((p) => p.progress), quality = Math.round(mine.reduce((n, p) => n + p.progress!.quality, 0) / Math.max(1, mine.length));
    if (guided) return <GuidedReward quality={quality} lines={mine.map(saved)} onAgain={() => void startOver()} onClose={leave} />;
    return <ReadingReward quality={quality} onAgain={() => void startOver()} onClose={leave} onGuided={journey.id ? undefined : () => { updateSettings({ chatDifficulty: 'GUIDED_SPEAKING' }); navigate(`/chat/${chatId}/GUIDED_SPEAKING`, { replace: true }); }} />;
  }
  const said = preview?.grammar, hidden = guided && !remembering, heard = preview && !guided ? heardWords(preview.text, target) : null;
  const explain = () => setDetails({ said: preview!.text, grammar: said!, target });
  return (
    <Page fill back={leave} title={data.chat.title} right={<><VoiceOnly /><ReportButton where="CHATS" what={() => `${data.chat.title} (${name}, ${chatId}, ${difficulty})`} /></>}>
      <div className="talk"><Segments total={data.phrases.length} done={shown} />
        <div className={`chat${speaking.state !== 'idle' || preview?.pcm ? ' off' : ''}`}>{data.phrases.slice(0, shown).map((p, i) => {
          const text = textOf(p);
          if (i === talking) return <Speaker key={`${p.info.id}!`} text={text} timed={(p.content.alignedText ?? []) as TimedWord[]} voice={voice} cover={p.content.coverSource ?? data.partner?.cover ?? null} name={name} onEnd={() => (i === shown - 1 && !ask ? goOn(data, shown) : setTalking(null))} />;
          if (!p.info.isUserPhrase) return <PartnerLine key={p.info.id} text={text} voice={voice} cover={p.content.coverSource ?? data.partner?.cover ?? null} onPlay={() => { if (talking === null && speaking.state === 'idle') setTalking(i); }} />;
          const mine = p.progress?.recognizedText ?? '', g = guided && p.progress ? saved(p) : null;
          return <MyLine key={p.info.id} text={g ? mine : text} words={text} audio={p.progress?.audioSource ?? null} onGrammar={g && !(right(g) && sameMeaning(g)) ? () => setDetails({ said: mine, grammar: g, target: text }) : undefined}>
            {g ? <Diff text={mine} ranges={wrongWords(g)} className="bad" /> : <Words text={text} heard={heardWords(mine, text)} />}</MyLine>;
        })}</div>
        {phrase && <div className="bottom panel">
          <div className="hint-box">{t(!guided ? 'chats.conversation.hint.read.and.speak' : hidden ? 'chats.conversation.hint.guided.speaking.say' : 'chats.conversation.hint.guided.speaking.remember')}</div>
          {said ? <GuidedResult key={preview.text} said={preview.text} grammar={said} target={target} onDetails={explain} />
            : <div className="say"><p className="phrase">{hidden ? '• • •' : <Words text={target} heard={heard} />}</p>
              <div className="row middle">{hidden ? <button className="link" onClick={() => setRemembering(true)}>{t('chats.conversation.guided.speaking.meaning.hint')}</button>
                : <><SayButton text={target} />{!guided && <><SayButton text={target} slow label={t('video.hint.slow.down')} /><AddWordsButton text={target} /></>}</>}</div></div>}
          <Answer speaking={speaking} said={preview?.pcm ?? null} again={again} onCancel={() => { setPreview(null); setRemembering(true); }} onSend={() => void send(preview!)}
            options={() => { setPreview(null); setAgain(false); setRemembering(false); return guided ? { maxMs: phraseTimeout(target) + 4000 } : { maxMs: phraseTimeout(target), endOfSpeechMs: END_OF_SPEECH_MS }; }} /></div>}
        {ask && talking === null && <div className="bottom panel"><div className="row">{ask === 'goOn' && <button className="btn second grow" onClick={() => void startOver()}>{t('common.start.over')}</button>}
          <button className="btn grow" onClick={() => (ask === 'again' ? void startOver() : setAsk(null))}>{t(ask === 'again' ? 'common.try.again' : 'common.continue')}</button></div></div>}
        {!ask && talking === null && shown === data.phrases.length && shown > 0 && <div className="bottom panel"><button className="btn block" onClick={() => setFinished(true)}>{t('screen.practice.modal.exit.button.close')}</button></div>}
      </div>
      {details && <GrammarSheet {...details} voice={voice} onClose={() => setDetails(null)} />}
    </Page>);
}
const Words = ({ text, heard }: { text: string; heard: boolean[] | null }) => <>{text.split(/\s+/).filter(Boolean).map((w, i) => <span key={i} className={heard?.[i] ? 'good' : ''}>{w} </span>)}</>;
const saved = (p: ChatPhrase): GrammarResult => ({
  corrected_sentence: p.progress!.guidedSpeakingCorrectedText, similarity: p.progress!.guidedSpeakingSimilarity, inserts: p.progress!.guidedSpeakingInserts, deletions: p.progress!.guidedSpeakingDeletions,
  replaces: p.progress!.guidedSpeakingReplaces, equals: p.progress!.guidedSpeakingEquals, recognized_sentence_list: null, improved_sentence_list: null,
});
/** What was said from memory: is the meaning right, is the grammar right, and how it is said well. */
function GuidedResult({ said, grammar: g, target, onDetails }: { said: string; grammar: GrammarResult; target: string; onDetails: () => void }) {
  const [open, setOpen] = useState<'meaning' | 'grammar' | null>(right(g) ? (sameMeaning(g) ? null : 'meaning') : 'grammar');
  const mark = (what: 'meaning' | 'grammar', ok: boolean, label: string) => <button className="result-chip" disabled={ok} aria-expanded={open === what} onClick={() => setOpen(open === what ? null : what)}><Icon name={ok ? 'ic_green_tick_in_circle_24' : 'ic_red_cross_in_circle_24_2'} />{label}</button>;
  return (
    <div className="say">{open && <div className="balloon appear" role="status"><b>{t(open === 'grammar' ? 'chats.conversation.guided.speaking.corrected.version' : 'chats.conversation.guided.speaking.meaning.hint')}</b>
      <p>{open === 'grammar' ? <Diff text={g.corrected_sentence ?? ''} ranges={betterWords(g)} className="good" /> : target}</p>
      {open === 'grammar' && <button className="btn low" onClick={onDetails}><Icon name="glasses" size={20} />{t('chats.conversation.free.speaking.details')}</button>}
      <button className="icon-btn shut" aria-label={t('common.cancel')} onClick={() => setOpen(null)}><Icon name="ic_close" size={16} /></button></div>}
      <div className="row middle">{mark('meaning', sameMeaning(g), t('chats.conversation.guided.speaking.meaning'))}{mark('grammar', right(g), t('chats.conversation.guided.speaking.grammar'))}</div>
      <p className="phrase"><Diff text={said} ranges={wrongWords(g)} className="bad" /></p></div>);
}

/** The frame of the results: "Try Again" and close at the top. */
export const Results = ({ title, onAgain, onClose, children }: { title?: ReactNode; onAgain?: () => void; onClose: () => void; children: ReactNode }) => (
  <Page fill back={onClose} title={title} right={onAgain && <button className="btn text low" onClick={onAgain}><Icon name="ic_try_again" size={20} />{t('common.try.again')}</button>}>{children}</Page>);
function ReadingReward({ quality, onAgain, onGuided, onClose }: { quality: number; onAgain: () => void; onGuided: (() => void) | undefined; onClose: () => void }) {
  const [title, setTitle] = useState('');
  return (
    <Results onAgain={onAgain} onClose={onClose}>
      <div className="col center" style={{ margin: 'auto', alignItems: 'center', gap: 28 }}><h1 className={title ? 'appear' : ''} style={{ minHeight: 36, fontSize: 30 }}>{title}</h1>
        <ScoreRing percent={quality} size={200} onEnd={() => { setTitle(oneOf(`episode.info.practice.${quality >= 80 ? 'success' : 'failure'}`)); effect('success.mp3'); }} /></div>
      <div className="bottom">{onGuided ? <><p className="tip-above">{t('chats.conversation.guided.speaking.reward.hint')}</p><button className="btn block" onClick={onGuided}><Icon name="ic_guided_speaking_button" />{t('chats.conversation.guided.speaking.reward.button')}</button><button className="btn text block" onClick={onClose}>{t('common.skip')}</button></>
        : <button className="btn block" onClick={onClose}>{t('common.continue')}</button>}</div></Results>);
}
function GuidedReward({ quality, lines, onAgain, onClose }: { quality: number; lines: GrammarResult[]; onAgain: () => void; onClose: () => void }) {
  const x = useFill(quality > 0);
  const part = (label: string, n: number) => <div className="card col center grow" style={{ padding: '24px 16px' }}><b className="shine" style={{ fontSize: 34 }}>{Math.round(n * x)}/{lines.length}</b><Bar value={n * x / lines.length} color="linear-gradient(90deg, #d7ff19, #9aff97)" /><span>{label}</span></div>;
  return (
    <Results onAgain={onAgain} onClose={onClose}>
      <div className="col" style={{ margin: 'auto 0', gap: 16 }}><div className="row" style={{ gap: 16 }}>{part(t('chats.conversation.guided.speaking.meaning'), lines.filter(sameMeaning).length)}{part(t('chats.conversation.guided.speaking.grammar'), lines.filter(right).length)}</div>
        <div className="card center"><Arc value={quality / 100 * x}><b className="shine" style={{ fontSize: 44, lineHeight: 1.1 }}>{Math.round(quality * x)}%</b><span>{t('common.total')}</span></Arc></div></div>
      <div className="bottom"><button className="btn block" onClick={onClose}>{t('screen.practice.guide.control.next')}</button></div></Results>);
}
