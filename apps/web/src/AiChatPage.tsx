import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Lightbulb, RotateCcw, Send, Square, Volume2 } from "lucide-react";
import {
  endConversation, getConversation, sendChatMessage, startConversation, topicEmoji,
  type ChatConversation, type ChatMessage, type ChatSummary,
} from "./ai-chat-api";
import { getApiErrorMessage } from "./auth-api";
import "./ai-chat.css";

type ChatData = { conversation: ChatConversation; messages: ChatMessage[] };

export function AiChatPage() {
  const { conversationId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const queryKey = ["ai-chat", "conversation", conversationId];
  const chat = useQuery({ queryKey, queryFn: () => getConversation(conversationId), staleTime: Infinity });
  const [draft, setDraft] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [summary, setSummary] = useState<ChatSummary | null>(null);
  const [error, setError] = useState("");
  const transcriptEnd = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const speech = useSpeech();

  const send = useMutation({
    mutationFn: (text: string) => sendChatMessage(conversationId, text),
    onMutate: (text) => { setPendingText(text); setError(""); },
    onSuccess: (result) => {
      queryClient.setQueryData<ChatData>(queryKey, (current) => current && {
        conversation: result.conversation,
        messages: [...current.messages, ...result.messages],
      });
      if (result.summary) setSummary(result.summary);
      void queryClient.invalidateQueries({ queryKey: ["ai-chat", "recent"] });
    },
    onError: (sendError, text) => { setError(getApiErrorMessage(sendError)); setDraft(text); },
    onSettled: () => { setPendingText(null); input.current?.focus(); },
  });

  const end = useMutation({
    mutationFn: () => endConversation(conversationId),
    onSuccess: ({ conversation }) => {
      queryClient.setQueryData<ChatData>(queryKey, (current) => current && { ...current, conversation });
      void queryClient.invalidateQueries({ queryKey: ["ai-chat", "recent"] });
    },
    onError: (endError) => setError(getApiErrorMessage(endError)),
  });

  const restart = useMutation({
    mutationFn: (topicId: string) => startConversation(topicId),
    onSuccess: ({ conversation }) => {
      setSummary(null);
      navigate(`/conversation/chat/${conversation.id}`, { replace: true });
    },
    onError: (restartError) => setError(getApiErrorMessage(restartError)),
  });

  const messages = chat.data?.messages ?? [];
  const conversation = chat.data?.conversation;
  const lastBot = [...messages].reverse().find((message) => !message.fromUser);

  useEffect(() => {
    transcriptEnd.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length, pendingText]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const text = draft.trim();
    if (!text || send.isPending || conversation?.ended) return;
    setDraft("");
    send.mutate(text);
  };

  if (chat.isPending) return <div className="dashboard-page ai-chat-page"><p className="ai-chat-state">Loading conversation…</p></div>;
  if (chat.isError || !conversation) {
    return (
      <div className="dashboard-page ai-chat-page">
        <p className="ai-chat-state">This conversation could not be opened. {chat.isError ? getApiErrorMessage(chat.error) : ""}</p>
        <Link className="ai-chat-link" to="/conversation">Back to AI Speaking</Link>
      </div>
    );
  }

  const topicId = conversation.topics[0];
  return (
    <div className="dashboard-page ai-chat-page">
      <header className="ai-chat-header">
        <Link className="ai-chat-back" to="/conversation" aria-label="Back to AI Speaking"><ArrowLeft size={20} /></Link>
        <span className="ai-chat-topic-icon" aria-hidden="true">{topicEmoji[topicId] ?? "💬"}</span>
        <div className="ai-chat-title">
          <h1>{conversation.title}</h1>
          <p>with Lola · level {conversation.level}</p>
        </div>
        {!conversation.ended && (
          <button type="button" className="ai-chat-end" onClick={() => end.mutate()} disabled={end.isPending}>
            <Square size={13} aria-hidden="true" /> End
          </button>
        )}
      </header>

      <section className="ai-chat-transcript" aria-label="Conversation" aria-live="polite">
        {messages.map((message) => (
          <Fragment key={message.id}>
            {message.fromUser
              ? <UserBubble message={message} />
              : <LolaBubble message={message} speaking={speech.speakingId === message.id} onSpeak={speech.supported ? () => speech.toggle(message.id, message.text) : undefined} />}
          </Fragment>
        ))}
        {pendingText !== null && (
          <>
            <div className="ai-bubble-row is-user"><div className="ai-bubble is-user is-pending">{pendingText}</div></div>
            <div className="ai-bubble-row"><LolaAvatar /><div className="ai-bubble is-typing" aria-label="Lola is typing"><span /><span /><span /></div></div>
          </>
        )}
        {conversation.ended && (
          <div className="ai-chat-summary">
            <CheckCircle2 size={22} aria-hidden="true" />
            <h2>Conversation finished</h2>
            <dl>
              <div><dt>Replies</dt><dd>{summary?.learnerTurns ?? conversation.learnerTurns}</dd></div>
              <div><dt>Corrections</dt><dd>{summary?.corrections ?? conversation.corrections}</dd></div>
              <div><dt>New words</dt><dd>{summary?.newWords ?? conversation.newWords}</dd></div>
            </dl>
            <div className="ai-chat-summary-actions">
              <button type="button" className="ai-chat-primary" onClick={() => restart.mutate(topicId)} disabled={restart.isPending}>
                <RotateCcw size={15} aria-hidden="true" /> {restart.isPending ? "Starting…" : "New conversation"}
              </button>
              <Link className="ai-chat-link" to="/conversation">Choose another topic</Link>
            </div>
          </div>
        )}
        <div ref={transcriptEnd} className="ai-chat-end-marker" />
      </section>

      {error && <p className="ai-chat-error" role="alert">{error}</p>}

      {!conversation.ended && (
        <div className="ai-chat-composer-wrap">
          {lastBot && lastBot.suggestions.length > 0 && pendingText === null && (
            <div className="ai-chat-suggestions" aria-label="Reply ideas">
              <Lightbulb size={14} aria-hidden="true" />
              {lastBot.suggestions.map((suggestion) => (
                <button type="button" key={suggestion} onClick={() => { setDraft(suggestion); input.current?.focus(); }}>{suggestion}</button>
              ))}
            </div>
          )}
          <form className="ai-chat-composer" onSubmit={submit}>
            <textarea
              ref={input}
              rows={1}
              value={draft}
              maxLength={500}
              placeholder="Write your answer in English…"
              aria-label="Your message"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); }
              }}
              autoFocus
            />
            <button type="submit" aria-label="Send" disabled={!draft.trim() || send.isPending}><Send size={18} aria-hidden="true" /></button>
          </form>
        </div>
      )}
    </div>
  );
}

function LolaAvatar() {
  return <img className="ai-chat-avatar" src="/assets/lolaspeak/logo-icon.webp" alt="" />;
}

function LolaBubble({ message, speaking, onSpeak }: { message: ChatMessage; speaking: boolean; onSpeak?: () => void }) {
  return (
    <div className="ai-bubble-row">
      <LolaAvatar />
      <div className="ai-bubble">
        <p>{withHighlights(message.text, message.highlights)}</p>
        {onSpeak && (
          <button type="button" className={`ai-bubble-speak${speaking ? " is-on" : ""}`} onClick={onSpeak} aria-label={speaking ? "Stop reading aloud" : "Read aloud"}>
            <Volume2 size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

function UserBubble({ message }: { message: ChatMessage }) {
  const correction = message.correction;
  const issues = correction?.issues.filter((issue) => !issue.minor) ?? [];
  return (
    <div className="ai-bubble-row is-user">
      <div className="ai-bubble-stack">
        <div className="ai-bubble is-user">{message.text}</div>
        {correction && (
          <div className="ai-correction">
            <p><span>Better</span>{correction.corrected}</p>
            {correction.natural !== correction.corrected && <p><span>More natural</span>{correction.natural}</p>}
            {issues.map((issue) => (
              <p key={`${issue.ruleId}-${issue.original}`} className="ai-correction-why">
                <span>{issue.ruleName}</span>{issue.explanation}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Marks the vocabulary words the engine highlighted (offsets are UTF-16, like JS strings). */
function withHighlights(text: string, highlights: ChatMessage["highlights"]): ReactNode {
  const sorted = [...highlights].filter((h) => h.start >= 0 && h.end <= text.length && h.start < h.end).sort((a, b) => a.start - b.start);
  const parts: ReactNode[] = [];
  let at = 0;
  for (const h of sorted) {
    if (h.start < at) continue;
    parts.push(text.slice(at, h.start));
    parts.push(<mark key={h.start} title={`New word: ${h.word}`}>{text.slice(h.start, h.end)}</mark>);
    at = h.end;
  }
  parts.push(text.slice(at));
  return parts;
}

/** Reads Lola's messages aloud with the system's text-to-speech voices. */
function useSpeech() {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); }, [supported]);

  const toggle = (id: string, text: string) => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    if (speakingId === id) { setSpeakingId(null); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.95;
    utterance.onend = () => setSpeakingId((current) => (current === id ? null : current));
    utterance.onerror = utterance.onend;
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  return { supported, speakingId, toggle };
}
