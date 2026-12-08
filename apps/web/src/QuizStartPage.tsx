import { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { getApiErrorMessage, getCurrentUser, saveOnboardingProgress } from "./auth-api";
import "./quiz-start.css";

type QuizStartScreenProps = {
  onNext: () => Promise<void>;
  isSaving: boolean;
  error: string;
};

export default function QuizStartPage() {
  const navigate = useNavigate();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const startQuiz = async () => {
    setIsSaving(true);
    setError("");
    try {
      const user = await getCurrentUser();
      if (!user.requiresOnboarding) {
        navigate("/dashboard", { replace: true });
        return;
      }
      await saveOnboardingProgress({ step: "start" });
      navigate("/name");
    } catch (requestError) {
      if (axios.isAxiosError(requestError) && requestError.response?.status === 401) {
        navigate("/login", { replace: true });
        return;
      }
      setError(getApiErrorMessage(requestError));
    } finally {
      setIsSaving(false);
    }
  };

  return <QuizStartScreen onNext={startQuiz} isSaving={isSaving} error={error} />;
}

export function QuizStartScreen({ onNext, isSaving, error }: QuizStartScreenProps) {
  return (
    <main className="quiz-start-page">
      <section className="quiz-start-main">
        <LinkBrand />
        <h1>Unleash your English potential</h1>
        <p>Get a personalized learning plan<br />tailored to your goals</p>
        <strong className="quiz-start-duration">3-MINUTE QUIZ</strong>
        <img className="quiz-start-brain" src="/assets/lolaspeak/startBrain.webp" alt="A glowing illustration of a brain" />
      </section>
      <footer className="quiz-start-footer">
        <div className="quiz-start-footer-content">
          {error && <p role="alert">{error}</p>}
          <button type="button" disabled={isSaving} onClick={() => void onNext()}>
            {isSaving ? "Saving..." : "Next step"}
          </button>
        </div>
      </footer>
    </main>
  );
}

function LinkBrand() {
  return (
    <div className="quiz-start-brand">
      <img src="/assets/lolaspeak/logo-icon.webp" alt="" />
      <span>Lola Speak</span>
    </div>
  );
}
