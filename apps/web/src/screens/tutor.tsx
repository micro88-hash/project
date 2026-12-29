/** AI Speaking: a talk about a topic with goals. Port of ChatPracticeInteractor (free speaking) and FreeSpeakingReward. The tutor's model runs on this device. */
import type { GrammarResult, TutorChat, TutorTurnRequest } from '@lolaspeak/data';
import { saveRecording } from '@lolaspeak/platform';
import { cefr, checkSentence, speechText, toWav, transcribe, tutorTurn, warmUp } from '@lolaspeak/speech';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { backend } from '../backend.ts';
import { GoalDone, Messaging, MyLine, PartnerLine, Stars, VoiceOnly } from '../chat.tsx';
import { t } from '../i18n.ts';
import { Diff, GrammarSheet, right, wrongWords } from '../mistakes.tsx';
import { ReportButton } from '../report.tsx';
import { Answer, askMicrophone, flame, useSpeaking } from '../speaking.tsx';
import { Tour } from '../tour.tsx';
import { Bar, Icon, Loading, Page, Pic, SayButton, sayText, toast, useBottom, useFill, usePracticeTime, useStopSound } from '../ui.tsx';
import { Palms } from './awards.tsx';
import { Results } from './chats.tsx';
import { useJourneyItem } from './journey.tsx';

const MAX_MS = 15_000, MAX_LETTERS = 500; // FreeSpeakingConfig, GrammarService
interface Preview { pcm: Float32Array; text: string; grammar: GrammarResult }

export function TutorPage() {
  const topic = Number(useParams().id);
  const journey = useJourneyItem('/topics'), { leave } = journey;
  usePracticeTime(); useStopSound();
  const [chat, setChat] = useState<TutorChat | null>(null), [failed, setFailed] = useState<Error>();
  const [thinking, setThinking] = useState(false), [first, setFirst] = useState(true), [heard, setHeard] = useState(false);
  /** A talk that was begun before: go on or start over. */
  const [ask, setAsk] = useState<'goOn' | 'again' | null>(null), [finished, setFinished] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null), [details, setDetails] = useState<{ said: string; grammar: GrammarResult } | null>(null);
  const [hint, setHint] = useState<string | null>(null), [goal, setGoal] = useState<string | null>(null);
  const alive = useRef(true), pending = useRef<TutorTurnRequest | null>(null);
  const voice = chat?.topic.voiceType ?? 'MALE';

  const say = (c: TutorChat) => { const m = c.messages.at(-1); if (m && !m.isUserPhrase) void sayText(m.message, { voice: c.topic.voiceType ?? 'MALE', key: `say|${c.topic.voiceType ?? 'MALE'}|${m.message}` }).then(() => alive.current && setHeard(true)); };
  const partnerTurn = async (r: TutorTurnRequest) => {
    pending.current = r;
    setThinking(true);
    try {
      const turn = await tutorTurn(r.itemId, r.state, r.text, r.level);
      const fresh = await backend.speak.commitTutorTurn(r.chatId, { text: turn.text, state: turn.state });
      pending.current = null;
      if (!alive.current) return;
      setChat(fresh); setFirst(false); say(fresh);
    } catch (e) { console.error(e); if (alive.current) toast(t('web.speech.failed')); } finally { if (alive.current) setThinking(false); }
  };
  const open = async () => {
    const x = await backend.speak.openTutorChat(topic);
    if (!alive.current) return;
    setChat(x.chat); setAsk(x.chat.completed ? 'again' : x.chat.messages.length ? 'goOn' : null);
    if (x.next && !x.chat.completed) await partnerTurn(x.next);
  };
  useEffect(() => {
    alive.current = true;
    void warmUp.speech().catch(console.error); void warmUp.tutor().then(() => alive.current && setFirst(false)).catch(console.error);
    open().catch((e: Error) => setFailed(e));
    return () => { alive.current = false; };
  }, [topic]); // eslint-disable-line react-hooks/exhaustive-deps
  useBottom([chat?.messages.length, thinking, preview, hint, ask]);
  const mine = !!chat && !thinking && !ask && !chat.completed && !pending.current && chat.messages.length > 0; // the learner's turn
  useEffect(() => { if (mine) void askMicrophone(); }, [mine]);

  const send = async (p: Preview) => {
    const task = chat!.task;
    try {
      const audio = await saveRecording(`audio-files/local/tutor/${chat!.chatId}_${chat!.messages.length}.wav`, await toWav(p.pcm));
      const x = await backend.speak.saveFreeSpeakingProgress(chat!.chatId, { text: p.text, quality: right(p.grammar) ? 100 : 0, audio, grammar: p.grammar });
      setPreview(null); setHint(null); setChat(x.chat);
      if (p.grammar.goal_completed) setGoal(task);
      if (x.chat.completed) { say(x.chat); await journey.finish(); } else if (x.next) void partnerTurn(x.next);
    } catch (e) { console.error(e); setPreview(p); toast(t('web.speech.failed')); }
  };
  const speaking = useSpeaking(async (pcm) => {
    const text = await transcribe(pcm);
    if (!text.trim()) { toast(t('web.nothing_heard')); return; }
    if (text.length > MAX_LETTERS) { toast(`${t('screen.chats.free.speaking.text.length.limit.title')} ${t('screen.chats.free.speaking.text.length.limit.message')}`); return; }
    const p = { pcm, text, grammar: await checkSentence(text, null, true, chat!.task, cefr(await backend.state.englishLevel())) as GrammarResult };
    setPreview(p);
    if (right(p.grammar)) { flame(); await new Promise((r) => setTimeout(r, 750)); await send(p); }
  });
  const startOver = async () => { await backend.speak.deleteFreeSpeakingChat(topic); setFinished(false); setPreview(null); setHint(null); setGoal(null); setFirst(false); await open(); };
  if (!chat) return <Page back title={t('content.kind.free.speaking')}><Loading error={failed} /></Page>;
  if (finished) return <Scorecard chat={chat} onAgain={() => void startOver()} onClose={leave} />;
  const cover = chat.topic.smallestImage ?? chat.topic.smallImage, partner = chat.messages.findLast((m) => !m.isUserPhrase);
  const level = preview?.grammar.nativeness?.level;
  const toggleHint = async () => setHint(hint === null ? (await speechText()).hint(partner?.message ?? '', chat.task ?? '') : null);
  return (
    <Page fill back={leave} title={chat.topic.description} right={<><VoiceOnly /><ReportButton where="FREE_SPEAKING" what={() => `${chat.topic.description} (${topic}, ${chat.chatId})`} /></>}>
      <div className="talk"><div className="reached"><Stars total={chat.totalTasks} done={chat.tasksCompleted} /></div>
        {goal !== null && <GoalDone key={goal} text={goal} onClose={() => setGoal(null)} />}
        <div className={`chat${speaking.state !== 'idle' || preview ? ' off' : ''}`}>{chat.messages.map((m, i) => (m.isUserPhrase
          ? <MyLine key={m.id} text={m.message} words={m.message} audio={m.audio} onGrammar={right(ofMessage(m)) ? undefined : () => setDetails({ said: m.message, grammar: ofMessage(m) })}><Diff text={m.message} ranges={wrongWords(ofMessage(m))} className="bad" /></MyLine>
          : <Fragment key={m.id}>{chat.completed && i === chat.messages.length - 1 && <div className="goals"><Stars total={chat.totalTasks} done={chat.totalTasks} /><span className="muted">{t('screen.chats.free.speaking.goals.achieved')}</span></div>}
            <PartnerLine text={m.message} voice={voice} cover={cover} /></Fragment>))}
          {thinking && <div className="line"><Pic src={cover} icon="ic_journey_chats_32" className="avatar" /><div className="bubble"><Messaging text={first ? t('web.speech.loading') : undefined} /></div></div>}</div>
        {mine && <div className="bottom panel">
          <div className="hint-box task"><p>{chat.task ?? t('screen.chat.user.input.hint.free.speaking')}</p>
            {chat.task && <button className="hint-toggle" aria-expanded={hint !== null} onClick={() => void toggleHint()}><Icon name="bulb" />{t('chats.conversation.guided.speaking.meaning.hint')}<Icon name="ic_chevron_right" size={18} /></button>}
            {hint !== null && <div className="row appear"><p className="grow strong">{hint}</p><SayButton text={hint} voice="FEMALE" /></div>}</div>
          {preview && <div className="say">{level && <p className="muted small">{t('screen.chats.free.speaking.phrase.level', level)}</p>}
            <div className="row middle"><p className="phrase"><Diff text={preview.text} ranges={wrongWords(preview.grammar)} className="bad" /></p>
              {!right(preview.grammar) && <button className="icon-btn" aria-label={t('chats.conversation.free.speaking.grammar.details.header')} title={t('chats.conversation.free.speaking.grammar.details.header')} onClick={() => setDetails({ said: preview.text, grammar: preview.grammar })}><Icon name="glasses" size={30} /></button>}</div></div>}
          <Answer speaking={speaking} said={preview?.pcm ?? null} ms={MAX_MS} options={() => { setPreview(null); return { maxMs: MAX_MS }; }} onCancel={() => setPreview(null)} onSend={() => void send(preview!)} /></div>}
        {!thinking && pending.current && <div className="bottom panel"><button className="btn block" onClick={() => void partnerTurn(pending.current!)}>{t('common.try.again')}</button></div>}
        {ask && !thinking && !pending.current && <div className="bottom panel"><div className="row">{ask === 'goOn' && <button className="btn second grow" onClick={() => void startOver()}>{t('common.start.over')}</button>}
          <button className="btn grow" onClick={() => (ask === 'again' ? void startOver() : setAsk(null))}>{t(ask === 'again' ? 'common.try.again' : 'common.continue')}</button></div></div>}
        {!ask && chat.completed && <div className="bottom panel"><button className="btn block" onClick={() => setFinished(true)}>{t('screen.practice.modal.exit.button.close')}</button></div>}
      </div>
      {mine && <Tour id="ai-speaking" when={heard && speaking.state === 'idle'} hints={[{ at: '.hint-toggle', text: t('chats.conversation.free.speaking.hint.hint') }, { at: '.answer .mic', text: t('chats.conversation.free.speaking.hint.answer') }]} />}
      {details && <GrammarSheet {...details} voice={voice} onClose={() => setDetails(null)} />}
    </Page>);
}
const ofMessage = (m: TutorChat['messages'][number]): GrammarResult => ({
  corrected_sentence: m.correctedText, similarity: m.similarity, inserts: m.inserts, deletions: m.deletions, replaces: m.replaces, equals: m.equals,
  recognized_sentence_list: m.recognizedSentenceList, improved_sentence_list: m.improvedSentenceList, nativeness: m.nativeness as GrammarResult['nativeness'],
});

/** "Your Scorecard" */
function Scorecard({ chat, onAgain, onClose }: { chat: TutorChat; onAgain: () => void; onClose: () => void }) {
  const p = chat.progress, quality = Math.round(p?.quality ?? 0), nativeness = p?.nativeness ?? 0, x = useFill(quality > 0 || nativeness > 0);
  const line = (label: string, value: number) => <div><div className="row between"><span>{label}</span><b>{Math.round(value * x)}%</b></div><Bar value={value / 100 * x} color="linear-gradient(90deg, #d7ff19, #9aff97, #56aeff)" /></div>;
  return (
    <Results title={t('screen.chats.free.speaking.your.scorecard')} onClose={onClose}>
      <div className="col" style={{ margin: 'auto 0', gap: 16 }}>
        <div className="card scores">{line(t('chats.conversation.free.speaking.reward.grammar.correct'), quality)}{line(t('chats.conversation.free.speaking.nativeness'), nativeness)}
          <div className="row between"><span>{t('chats.conversation.free.speaking.reward.average.level')}</span><b style={{ color: 'var(--brand)' }}>{p?.averageLevel ?? 'A1'}</b></div></div>
        <div className="card row between wrap"><span>{t('screen.chats.free.speaking.goals.completed', chat.tasksCompleted, chat.totalTasks)}</span><Stars total={chat.totalTasks} done={chat.tasksCompleted} size={26} /></div>
        <Palms><b style={{ fontSize: 48, lineHeight: 1.1 }}>{p?.wordsSpoken ?? 0}</b><span>{t('screen.profile.progress.words.spoken')}</span></Palms></div>
      <div className="bottom"><div className="row"><button className="btn second grow" onClick={onAgain}>{t('common.start.over')}</button><button className="btn grow" onClick={onClose}>{t('common.continue')}</button></div></div></Results>);
}
