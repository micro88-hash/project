import { useEffect, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { AudioLines, Check, ChevronLeft, ChevronRight, Lock, Star, UserRound } from "lucide-react";
import { programSections, speakingTopics, type SpeakingScenario, type SpeakingTopic } from "./ai-speaking-data";
import "./ai-speaking.css";

type View = "program" | "topics";
type CarouselItem = { topic: SpeakingTopic; scenario: SpeakingScenario };

// Learner progress is not stored yet; the progress API will supply these values.
const completedSectionCount = 0;
const topicProgress: Record<string, number> = {};

const favoritesKey = "lolaspeak.aiSpeaking.favorites";
const engineNotice = "Practice sessions will open here once the AI speaking engine is connected.";

const carouselItems: CarouselItem[] = speakingTopics.flatMap((topic) =>
  topic.scenarios.map((scenario) => ({ topic, scenario })),
);

export function AiSpeakingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view: View = searchParams.get("view") === "topics" ? "topics" : "program";
  const [notice, setNotice] = useState("");

  const selectView = (next: View) => {
    setNotice("");
    setSearchParams(next === "program" ? {} : { view: next }, { replace: true });
  };

  return (
    <div className="dashboard-page ai-speaking-page">
      <header className="ai-speaking-header">
        <span className="ai-speaking-mark" aria-hidden="true"><AudioLines size={20} /></span>
        <div>
          <h1>AI Speaking</h1>
          <p>Talk through real situations with an AI partner, one step at a time.</p>
        </div>
      </header>

      <div className="ai-speaking-tabs" role="tablist" aria-label="Practice mode">
        <button type="button" role="tab" id="ai-tab-program" aria-controls="ai-panel-program" aria-selected={view === "program"} onClick={() => selectView("program")}>Program</button>
        <button type="button" role="tab" id="ai-tab-topics" aria-controls="ai-panel-topics" aria-selected={view === "topics"} onClick={() => selectView("topics")}>By Topic</button>
      </div>

      {view === "program"
        ? <ProgramPanel onStart={() => setNotice(engineNotice)} />
        : <TopicsPanel onStart={() => setNotice(engineNotice)} onNotice={setNotice} />}

      <p className="ai-speaking-notice" role="status">{notice}</p>
    </div>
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

function TopicsPanel({ onStart, onNotice }: { onStart: () => void; onNotice: (message: string) => void }) {
  const [index, setIndex] = useState(0);
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const active = carouselItems[index];

  useEffect(() => {
    window.localStorage.setItem(favoritesKey, JSON.stringify(favorites));
  }, [favorites]);

  const go = (next: number) => {
    if (next >= 0 && next < carouselItems.length) setIndex(next);
  };

  const onStageKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") { event.preventDefault(); go(index - 1); }
    if (event.key === "ArrowRight") { event.preventDefault(); go(index + 1); }
  };

  const toggleFavorite = (id: string) =>
    setFavorites((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  const selectTopic = (topic: SpeakingTopic) => {
    const first = carouselItems.findIndex((item) => item.topic.id === topic.id);
    if (first >= 0) { setIndex(first); onNotice(""); }
    else onNotice(`Scenarios for ${topic.title} are coming soon.`);
  };

  return (
    <section className="ai-topics" role="tabpanel" id="ai-panel-topics" aria-labelledby="ai-tab-topics">
      {active ? (
        <>
          <div className="ai-carousel" role="group" aria-roledescription="carousel" aria-label="Scenarios" tabIndex={0} onKeyDown={onStageKey}>
            <div className="ai-carousel-track" style={{ "--index": index } as CSSProperties}>
              {carouselItems.map((item, itemIndex) => {
                const isActive = itemIndex === index;
                const isFavorite = favorites.includes(item.scenario.id);
                return (
                  <article
                    key={item.scenario.id}
                    className={`ai-scenario-card${isActive ? " is-active" : ""}`}
                    aria-hidden={!isActive}
                    aria-label={`${item.topic.title}: ${item.scenario.title}`}
                    onClick={isActive ? undefined : () => go(itemIndex)}
                  >
                    <header>
                      <span className="ai-scenario-topic"><span aria-hidden="true">{item.topic.emoji}</span>{item.topic.title}</span>
                      <button
                        type="button"
                        className={`ai-favorite${isFavorite ? " is-on" : ""}`}
                        aria-pressed={isFavorite}
                        aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
                        tabIndex={isActive ? 0 : -1}
                        onClick={(event) => { event.stopPropagation(); toggleFavorite(item.scenario.id); }}
                      >
                        <Star size={16} aria-hidden="true" />
                      </button>
                    </header>
                    <span className="ai-partner">
                      {item.scenario.partner.image
                        ? <img src={`/assets/lolaspeak/${item.scenario.partner.image}`} alt={item.scenario.partner.name} />
                        : <UserRound size={58} strokeWidth={1.4} aria-hidden="true" />}
                    </span>
                    <strong>{item.scenario.title}</strong>
                  </article>
                );
              })}
            </div>
            <button type="button" className="ai-carousel-arrow is-prev" aria-label="Previous scenario" disabled={index === 0} onClick={() => go(index - 1)}><ChevronLeft size={20} aria-hidden="true" /></button>
            <button type="button" className="ai-carousel-arrow is-next" aria-label="Next scenario" disabled={index === carouselItems.length - 1} onClick={() => go(index + 1)}><ChevronRight size={20} aria-hidden="true" /></button>
          </div>
          <p className="ai-carousel-count" aria-live="polite">{index + 1} / {carouselItems.length}</p>
          <button type="button" className="ai-start" onClick={onStart}>Start</button>
        </>
      ) : (
        <p className="ai-empty">Scenarios will appear here once topic content is added.</p>
      )}

      <h2 className="ai-topics-title">Topics</h2>
      <div className="ai-topic-grid">
        {speakingTopics.map((topic) => {
          const progress = topicProgress[topic.id] ?? 0;
          const isSelected = active?.topic.id === topic.id;
          return (
            <button type="button" key={topic.id} className={`ai-topic-tile${isSelected ? " is-selected" : ""}`} aria-pressed={isSelected} onClick={() => selectTopic(topic)}>
              <span className="ai-topic-emoji" aria-hidden="true">{topic.emoji}</span>
              <span className="ai-topic-name">{topic.title}</span>
              <span className="ai-topic-progress" role="progressbar" aria-label={`${topic.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                <span style={{ width: `${progress * 100}%` }} />
              </span>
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
