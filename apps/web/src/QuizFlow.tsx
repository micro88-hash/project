import { useState } from "react";
import { useLocation, useNavigate, Navigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import { completeOnboarding, getApiErrorMessage, saveOnboardingProgress } from "./auth-api";
import type { OnboardingAnswers, OnboardingProgress, OnboardingProgressUpdate } from "./auth-api";
import "./quiz.css";

const steps = [
  "name",
  "personalPlan",
  "level",
  "how",
  "learningEfficiencyFocus",
  "why",
  "goodHands1",
  "test",
] as const;

type Step = typeof steps[number];
type ProfileAnswers = Omit<OnboardingAnswers, "englishQuizAnswers">;
type Choice = { value: string; label: string; detail?: string };

const learningGoals: Choice[] = [
  { value: "travel", label: "Travel with confidence", detail: "Feel ready for real-world conversations." },
  { value: "career", label: "Grow my career", detail: "Communicate clearly at work." },
  { value: "study", label: "Study or take an exam", detail: "Build skills for school and tests." },
  { value: "daily-conversation", label: "Everyday conversations", detail: "Make English part of my daily life." },
];

const levels: Choice[] = [
  { value: "beginner", label: "I’m just getting started" },
  { value: "elementary", label: "I know a little English" },
  { value: "intermediate", label: "I can hold a conversation" },
  { value: "advanced", label: "I’m comfortable, but want to improve" },
  { value: "not-sure", label: "I’m not sure yet" },
];

const learningStyles: Choice[] = [
  { value: "short-lessons", label: "Short lessons", detail: "Quick practice that fits a busy day." },
  { value: "conversation-practice", label: "Real conversations", detail: "Learn by listening and speaking." },
  { value: "structured-study", label: "A clear study path", detail: "Step-by-step lessons and progress." },
  { value: "mixed-practice", label: "A mix of everything", detail: "Keep practice varied and flexible." },
];

const focusOptions: Choice[] = [
  { value: "speaking", label: "Speaking" },
  { value: "listening", label: "Listening" },
  { value: "vocabulary", label: "Vocabulary" },
  { value: "grammar", label: "Grammar" },
  { value: "pronunciation", label: "Pronunciation" },
];

const motivations: Choice[] = [
  { value: "career", label: "A new opportunity at work" },
  { value: "travel", label: "A trip or new place" },
  { value: "study", label: "Education or an exam" },
  { value: "confidence", label: "Feeling more confident" },
  { value: "personal-growth", label: "A goal I set for myself" },
];

const questions = [
  { prompt: "She ___ to work every day.", options: ["go", "goes", "going"], answer: 1 },
  { prompt: "I have lived here ___ 2020.", options: ["since", "for", "during"], answer: 0 },
  { prompt: "Could you ___ me where the station is?", options: ["say", "tell", "speak"], answer: 1 },
  { prompt: "If I had more time, I ___ a new language.", options: ["learn", "will learn", "would learn"], answer: 2 },
  { prompt: "The meeting was postponed ___ the manager was ill.", options: ["because", "although", "unless"], answer: 0 },
];

type QuizFlowProps = {
  initialName: string;
  onboarding: OnboardingProgress;
};

export default function QuizFlow({ initialName, onboarding }: QuizFlowProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const step = location.pathname.split("/").filter(Boolean).pop() as Step | undefined;
  const stepIndex = step ? steps.indexOf(step) : -1;
  const [profile, setProfile] = useState<ProfileAnswers>({
    preferredName: onboarding.preferredName ?? initialName,
    learningGoal: onboarding.learningGoal ?? "",
    englishLevel: onboarding.englishLevel ?? "",
    practiceStyle: onboarding.practiceStyle ?? "",
    focusAreas: onboarding.focusAreas ?? [],
    motivation: onboarding.motivation ?? "",
  });
  const [questionIndex, setQuestionIndex] = useState(onboarding.englishQuizQuestionIndex ?? 0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>(() =>
    onboarding.englishQuizAnswers.reduce<Record<number, number>>((answers, answer, index) => {
      answers[index] = answer;
      return answers;
    }, {}),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [resultScore, setResultScore] = useState<number | null>(null);

  if (stepIndex < 0 || !step) {
    return <Navigate to="/start" replace />;
  }

  const isTest = step === "test";
  const question = questions[questionIndex];
  const canContinue = (() => {
    if (step === "name") return profile.preferredName.trim().length > 0;
    if (step === "personalPlan") return Boolean(profile.learningGoal);
    if (step === "level") return Boolean(profile.englishLevel);
    if (step === "how") return Boolean(profile.practiceStyle);
    if (step === "learningEfficiencyFocus") return profile.focusAreas.length > 0;
    if (step === "why") return Boolean(profile.motivation);
    if (isTest) return selectedAnswers[questionIndex] !== undefined;
    return true;
  })();

  const updateProfile = (key: keyof ProfileAnswers, value: string | string[]) => {
    setProfile((current) => ({ ...current, [key]: value }));
  };

  const toggleFocus = (value: string) => {
    setProfile((current) => {
      const selected = current.focusAreas.includes(value)
        ? current.focusAreas.filter((area) => area !== value)
        : current.focusAreas.length < 3
          ? [...current.focusAreas, value]
          : current.focusAreas;
      return { ...current, focusAreas: selected };
    });
  };

  const submitQuiz = async () => {
    setError("");
    const englishQuizAnswers = questions.flatMap((_, index) => {
      const answer = selectedAnswers[index];
      return answer === undefined ? [] : [answer];
    });
    if (englishQuizAnswers.length !== questions.length) {
      setError("Please answer every question before finishing.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await completeOnboarding({ ...profile, englishQuizAnswers });
      setResultScore(result.englishQuizScore);
    } catch (submitError) {
      setError(getApiErrorMessage(submitError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const saveStep = async (update: OnboardingProgressUpdate): Promise<boolean> => {
    setError("");
    setIsSubmitting(true);
    try {
      await saveOnboardingProgress(update);
      return true;
    } catch (saveError) {
      setError(getApiErrorMessage(saveError));
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const continueStep = async () => {
    setError("");
    if (isTest) {
      if (questionIndex < questions.length - 1) {
        const englishQuizAnswers = questions.flatMap((_, index) => {
          const answer = index === questionIndex ? selectedAnswers[questionIndex] : selectedAnswers[index];
          return answer === undefined ? [] : [answer];
        });
        const nextQuestionIndex = questionIndex + 1;
        const saved = await saveStep({
          step: "test",
          englishQuizAnswers,
          englishQuizQuestionIndex: nextQuestionIndex,
        });
        if (!saved) return;
        setQuestionIndex(nextQuestionIndex);
      } else {
        void submitQuiz();
      }
      return;
    }

    let update: OnboardingProgressUpdate;
    if (step === "name") {
      update = { step, preferredName: profile.preferredName.trim() };
    } else if (step === "personalPlan") {
      update = { step, learningGoal: profile.learningGoal };
    } else if (step === "level") {
      update = { step, englishLevel: profile.englishLevel };
    } else if (step === "how") {
      update = { step, practiceStyle: profile.practiceStyle };
    } else if (step === "learningEfficiencyFocus") {
      update = { step, focusAreas: profile.focusAreas };
    } else if (step === "why") {
      update = { step, motivation: profile.motivation };
    } else {
      update = { step: "goodHands1" };
    }

    const saved = await saveStep(update);
    if (!saved) return;
    navigate(step === "goodHands1" ? "/test" : `/${steps[stepIndex + 1]}`);
  };

  const skipName = async () => {
    const preferredName = initialName.trim() || "Learner";
    const saved = await saveStep({ step: "name", preferredName });
    if (!saved) return;
    setProfile((current) => ({ ...current, preferredName }));
    navigate("/personalPlan");
  };

  const goBack = () => {
    if (isTest && questionIndex > 0) {
      setQuestionIndex((current) => current - 1);
      return;
    }
    if (stepIndex > 0) {
      navigate(`/${steps[stepIndex - 1]}`);
    }
  };

  const handleFinish = () => navigate("/dashboard", { replace: true });

  return (
    <main className="quiz-page">
      <div className="quiz-content">
        <header className="quiz-header">
          {resultScore === null && (
            <button className="quiz-back" type="button" onClick={goBack} aria-label="Go back">
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="quiz-brand">
            <img src="/assets/lolaspeak/logo-icon.webp" alt="" />
            <span>Lola Speak</span>
          </div>
          {resultScore === null && (
            <div className="quiz-progress" aria-label={isTest ? `Question ${questionIndex + 1} of ${questions.length}` : `Step ${stepIndex + 1} of 7`}>
              {isTest
                ? questions.map((item, index) => (
                  <span key={item.prompt} className={index <= questionIndex ? "is-current" : ""} />
                ))
                : steps.slice(0, 7).map((item, index) => (
                  <span key={item} className={index <= stepIndex ? "is-current" : ""} />
                ))}
            </div>
          )}
        </header>

        {resultScore !== null ? (
          <section className="quiz-panel quiz-result" aria-live="polite">
            <div className="quiz-icon"><Sparkles size={32} /></div>
            <p className="quiz-kicker">ENGLISH CHECK COMPLETE</p>
            <h1>Your starting point is ready</h1>
            <p className="quiz-subtitle">You answered {resultScore} of {questions.length} questions correctly. Your learning preferences are saved to your Lola Speak account.</p>
            <div className="quiz-score">{resultScore}<span> / {questions.length}</span></div>
            <button className="quiz-primary" type="button" onClick={handleFinish}>
              Continue to Lola Speak <ArrowRight size={18} />
            </button>
          </section>
        ) : (
          <section className="quiz-panel">
            {step === "name" && (
              <>
                <p className="quiz-kicker">LET’S MAKE THIS YOURS</p>
                <h1>What should we call you?</h1>
                <label className="quiz-name-field">
                  <span aria-hidden="true">✦</span>
                  <input value={profile.preferredName} maxLength={60} onChange={(event) => updateProfile("preferredName", event.target.value)} placeholder="Your name" autoComplete="given-name" />
                </label>
                <button className="quiz-skip" type="button" disabled={isSubmitting} onClick={() => void skipName()}>Skip for now</button>
              </>
            )}

            {step === "personalPlan" && (
              <>
                <p className="quiz-kicker">YOUR GOAL</p>
                <h1>What would you like English to help you do?</h1>
                <ChoiceGrid options={learningGoals} value={profile.learningGoal} onSelect={(value) => updateProfile("learningGoal", value)} />
              </>
            )}

            {step === "level" && (
              <>
                <p className="quiz-kicker">YOUR CURRENT LEVEL</p>
                <h1>How comfortable are you with English today?</h1>
                <ChoiceGrid options={levels} value={profile.englishLevel} onSelect={(value) => updateProfile("englishLevel", value)} />
              </>
            )}

            {step === "how" && (
              <>
                <p className="quiz-kicker">YOUR LEARNING STYLE</p>
                <h1>What kind of practice keeps you engaged?</h1>
                <ChoiceGrid options={learningStyles} value={profile.practiceStyle} onSelect={(value) => updateProfile("practiceStyle", value)} />
              </>
            )}

            {step === "learningEfficiencyFocus" && (
              <>
                <p className="quiz-kicker">CHOOSE UP TO THREE</p>
                <h1>What would you most like to improve?</h1>
                <div className="quiz-choice-grid quiz-choice-grid-compact">
                  {focusOptions.map((option) => {
                    const selected = profile.focusAreas.includes(option.value);
                    return (
                      <button key={option.value} className={`quiz-choice${selected ? " is-selected" : ""}`} type="button" aria-pressed={selected} onClick={() => toggleFocus(option.value)}>
                        <span className="quiz-choice-indicator">{selected ? <Check size={16} /> : null}</span>
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="quiz-helper">{profile.focusAreas.length} of 3 selected</p>
              </>
            )}

            {step === "why" && (
              <>
                <p className="quiz-kicker">WHAT MATTERS TO YOU</p>
                <h1>What’s motivating you right now?</h1>
                <ChoiceGrid options={motivations} value={profile.motivation} onSelect={(value) => updateProfile("motivation", value)} />
              </>
            )}

            {step === "goodHands1" && (
              <>
                <div className="quiz-icon"><Sparkles size={32} /></div>
                <p className="quiz-kicker">A PLAN THAT STARTS WITH YOU</p>
                <h1>You’re in good hands</h1>
                <p className="quiz-subtitle">Your goals and learning preferences are ready. Next, try a short English check so Lola Speak can save a useful starting point for your journey.</p>
                <div className="quiz-summary">
                  <span><strong>Goal</strong>{learningGoals.find((option) => option.value === profile.learningGoal)?.label}</span>
                  <span><strong>Focus</strong>{profile.focusAreas.map((value) => focusOptions.find((option) => option.value === value)?.label).join(", ")}</span>
                </div>
              </>
            )}

            {isTest && question && (
              <>
                <p className="quiz-kicker">ENGLISH CHECK · {questionIndex + 1} OF {questions.length}</p>
                <h1>{question.prompt}</h1>
                <div className="quiz-choice-grid">
                  {question.options.map((option, index) => (
                    <button key={option} className={`quiz-choice${selectedAnswers[questionIndex] === index ? " is-selected" : ""}`} type="button" aria-pressed={selectedAnswers[questionIndex] === index} onClick={() => setSelectedAnswers((current) => ({ ...current, [questionIndex]: index }))}>
                      <span className="quiz-choice-indicator">{selectedAnswers[questionIndex] === index ? <Check size={16} /> : null}</span>
                      <span>{option}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {error && <p className="quiz-error" role="alert">{error}</p>}
          </section>
        )}
      </div>

      {resultScore === null && (
        <footer className="quiz-footer">
          <button className="quiz-primary" type="button" disabled={!canContinue || isSubmitting} onClick={() => void continueStep()}>
            {isSubmitting
              ? "Saving your progress..."
              : isTest
                ? questionIndex === questions.length - 1 ? "Finish English check" : "Next question"
                : step === "goodHands1" ? "Start English check" : "Next step"}
            {!isSubmitting && <ArrowRight size={18} />}
          </button>
        </footer>
      )}
    </main>
  );
}

function ChoiceGrid({ options, value, onSelect }: { options: Choice[]; value: string; onSelect: (value: string) => void }) {
  return (
    <div className="quiz-choice-grid">
      {options.map((option) => (
        <button key={option.value} className={`quiz-choice${value === option.value ? " is-selected" : ""}`} type="button" aria-pressed={value === option.value} onClick={() => onSelect(option.value)}>
          <span className="quiz-choice-indicator">{value === option.value ? <Check size={16} /> : null}</span>
          <span>
            <strong>{option.label}</strong>
            {option.detail && <small>{option.detail}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}
