import { useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, AudioLines, Check, ChevronLeft, ChevronRight, Lock, MessageCircle, Star } from "lucide-react";
import { getChatTopics, getRecentConversations, startConversation, topicEmoji, type ChatTopic } from "./ai-chat-api";
import { getApiErrorMessage } from "./auth-api";
import { programSections } from "./ai-speaking-data";
import "./ai-speaking.css";

type View = "program" | "topics";

// Program progress is not stored yet; it will come with the program content.
const completedSectionCount = 0;

const favoritesKey = "lolaspeak.aiSpeaking.favorites";

export function AiSpeakingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view: View = searchParams.get("view") === "program" ? "program" : "topics";
  const [notice, setNotice] = useState("");

  const selectView = (next: View) => {
    setNotice("");
    setSearchParams(next === "topics" ? {} : { view: next }, { replace: true });
  };

  return (
    <div className="dashboard-page ai-speaking-page">
      <header className="ai-speaking-header">
        <span className="ai-speaking-mark" aria-hidden="true"><AudioLines size={20} /></span>
        <div>
          <h1>AI Speaking</h1>
          <p>Talk through real situations with Lola, your AI practice partner. Everything runs on this device.</p>
        </div>
      </header>

      <ContinueCard />

      <div className="ai-speaking-tabs" role="tablist" aria-label="Practice mode">
        <button type="button" role="tab" id="ai-tab-program" aria-controls="ai-panel-program" aria-selected={view === "program"} onClick={() => selectView("program")}>Program</button>
        <button type="button" role="tab" id="ai-tab-topics" aria-controls="ai-panel-topics" aria-selected={view === "topics"} onClick={() => selectView("topics")}>By Topic</button>
      </div>

      {view === "program"
        ? <ProgramPanel onStart={() => setNotice("Program sections open once their content is added. Meanwhile, pick a topic in By Topic.")} />
        : <TopicsPanel onNotice={setNotice} />}

      <p className="ai-speaking-notice" role="status">{notice}</p>
    </div>
  );
}

/** Offers to resume the learner's open conversation, if there is one. */
function ContinueCard() {
  const navigate = useNavigate();
  const recent = useQuery({ queryKey: ["ai-chat", "recent"], queryFn: () => getRecentConversations(1), staleTime: 0 });
  const open = recent.data?.find((conversation) => !conversation.ended);
  if (!open) return null;
  return (
    <button type="button" className="ai-continue" onClick={() => navigate(`/conversation/chat/${open.id}`)}>
      <span className="ai-continue-icon" aria-hidden="true">{topicEmoji[open.topics[0]] ?? "💬"}</span>
      <span className="ai-continue-copy">
        <small>Continue your conversation</small>
        <strong>{open.title}</strong>
      </span>
      <span className="ai-continue-meta">{open.learnerTurns} {open.learnerTurns === 1 ? "reply" : "replies"}</span>
      <ArrowRight size={18} aria-hidden="true" />
    </button>
  );
}

function ProgramPanel({ onStart }: { onStart: () => void }) {
  return (
    <section className="ai-section-list" role="tabpanel" id="ai-panel-program" aria-labelledby="ai-tab-program">
      {programSections.map((section, index) => {
        const status = index < completedSectionCount ? "done" : index === completedSectionCount ? "current" : "locked";
        return (
          <button
            type="button"
            key={section.id}
            className={`ai-section-card is-${status}`}
            disabled={status === "locked"}
            aria-label={`${section.title}${status === "locked" ? ", locked" : status === "done" ? ", completed" : ""}`}
            onClick={onStart}
          >
            <span>{section.title}</span>
            {status === "locked" && <Lock className="ai-section-status" size={17} aria-hidden="true" />}
            {status === "done" && <Check className="ai-section-status" size={18} aria-hidden="true" />}
          </button>
        );
      })}
    </section>
  );
}

function TopicsPanel({ onNotice }: { onNotice: (message: string) => void }) {
  const navigate = useNavigate();
  const topics = useQuery({ queryKey: ["ai-chat", "topics"], queryFn: getChatTopics, staleTime: Infinity });
  const [index, setIndex] = useState(0);
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const list = topics.data ?? [];
  const active: ChatTopic | undefined = list[index];

  const start = useMutation({
    mutationFn: (topicId: string) => startConversation(topicId),
    onSuccess: ({ conversation }) => navigate(`/conversation/chat/${conversation.id}`),
    onError: (error) => onNotice(getApiErrorMessage(error)),
  });

  useEffect(() => {
    window.localStorage.setItem(favoritesKey, JSON.stringify(favorites));
  }, [favorites]);

  const go = (next: number) => {
    if (next >= 0 && next < list.length) setIndex(next);
  };

  const onStageKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") { event.preventDefault(); go(index - 1); }
    if (event.key === "ArrowRight") { event.preventDefault(); go(index + 1); }
  };

  const toggleFavorite = (id: string) =>
    setFavorites((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  if (topics.isPending) return <p className="ai-empty" role="tabpanel" id="ai-panel-topics">Loading topics…</p>;
  if (topics.isError) {
    return <p className="ai-empty" role="tabpanel" id="ai-panel-topics">Topics could not be loaded: {getApiErrorMessage(topics.error)}</p>;
  }

  return (
    <section className="ai-topics" role="tabpanel" id="ai-panel-topics" aria-labelledby="ai-tab-topics">
      <div className="ai-carousel" role="group" aria-roledescription="carousel" aria-label="Topics" tabIndex={0} onKeyDown={onStageKey}>
        <div className="ai-carousel-track" style={{ "--index": index } as CSSProperties}>
          {list.map((topic, topicIndex) => {
            const isActive = topicIndex === index;
            const isFavorite = favorites.includes(topic.id);
            return (
              <article
                key={topic.id}
                className={`ai-scenario-card${isActive ? " is-active" : ""}`}
                aria-hidden={!isActive}
                aria-label={topic.name}
                onClick={isActive ? undefined : () => go(topicIndex)}
              >
                <header>
                  <span className="ai-scenario-topic"><span aria-hidden="true">{topicEmoji[topic.id] ?? "💬"}</span>{topic.name}</span>
                  <button
                    type="button"
                    className={`ai-favorite${isFavorite ? " is-on" : ""}`}
                    aria-pressed={isFavorite}
                    aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
                    tabIndex={isActive ? 0 : -1}
                    onClick={(event) => { event.stopPropagation(); toggleFavorite(topic.id); }}
                  >
                    <Star size={16} aria-hidden="true" />
                  </button>
                </header>
                <span className="ai-partner"><img src="/assets/lolaspeak/logo-icon.webp" alt="Lola, your AI practice partner" /></span>
                <strong>{topic.description}</strong>
                <small className="ai-scenario-meta">
                  <MessageCircle size={13} aria-hidden="true" />
                  {topic.id === "free" ? "Talk about anything" : `${topic.scenarioCount} conversation scenarios`}
                </small>
              </article>
            );
          })}
        </div>
        <button type="button" className="ai-carousel-arrow is-prev" aria-label="Previous topic" disabled={index === 0} onClick={() => go(index - 1)}><ChevronLeft size={20} aria-hidden="true" /></button>
        <button type="button" className="ai-carousel-arrow is-next" aria-label="Next topic" disabled={index === list.length - 1} onClick={() => go(index + 1)}><ChevronRight size={20} aria-hidden="true" /></button>
      </div>
      <p className="ai-carousel-count" aria-live="polite">{index + 1} / {list.length}</p>
      <button type="button" className="ai-start" disabled={!active || start.isPending} onClick={() => active && start.mutate(active.id)}>
        {start.isPending ? "Starting…" : "Start"}
      </button>

      <h2 className="ai-topics-title">Topics</h2>
      <div className="ai-topic-grid">
        {list.map((topic, topicIndex) => {
          const isSelected = topicIndex === index;
          return (
            <button type="button" key={topic.id} className={`ai-topic-tile${isSelected ? " is-selected" : ""}`} aria-pressed={isSelected} onClick={() => { setIndex(topicIndex); onNotice(""); }}>
              <span className="ai-topic-emoji" aria-hidden="true">{topicEmoji[topic.id] ?? "💬"}</span>
              <span className="ai-topic-name">{topic.name}</span>
              {favorites.includes(topic.id) && <Star className="ai-topic-favorite" size={13} aria-label="Favorite" />}
              {topic.scenarioCount > 0 && (
                <span className="ai-topic-progress" role="progressbar" aria-label={`${topic.name}: ${topic.completedScenarios} of ${topic.scenarioCount} scenarios completed`} aria-valuemin={0} aria-valuemax={topic.scenarioCount} aria-valuenow={topic.completedScenarios}>
                  <span style={{ width: `${Math.min(100, (topic.completedScenarios / topic.scenarioCount) * 100)}%` }} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function readFavorites(): string[] {
  try {
    const stored = JSON.parse(window.localStorage.getItem(favoritesKey) ?? "[]");
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}
