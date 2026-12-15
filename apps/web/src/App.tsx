import { useEffect, useState } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { Award, BarChart3, Bell, BookOpen, Flame, GraduationCap, Headphones, LogOut, MessageCircle, Mic2, Settings, TrendingUp, Video, Volume2 } from "lucide-react";
import { AiChatPage } from "./AiChatPage";
import { AiSpeakingPage } from "./AiSpeakingPage";
import { AchievementsPage, ChallengePage, CoursesPage, Dashboard, GrammarLessonPage, GrammarPage, LearningPlanPage, ListeningPage, NotificationsPage, PronunciationPage, ProgressPage, SettingsPage, SpeakingFeedbackPage, SpeakingPracticePage, VideoLessonPage, VideoLessonsPage, VocabularyPage, VocabularyReviewPage } from "./pages";
import { ForgotPassword, Login, Register } from "./AuthPages";
import LandingPage from "./LandingPage";
import { getApiErrorMessage, getCurrentUser, logoutAccount, type AuthUser } from "./auth-api";
import QuizFlow from "./QuizFlow";
import QuizStartPage from "./QuizStartPage";

const navigation = [
  { to: "/dashboard", label: "Dashboard", icon: BarChart3 },
  { to: "/challenge", label: "Daily challenge", icon: Flame },
  { to: "/progress", label: "My progress", icon: TrendingUp },
  { to: "/achievements", label: "Achievements", icon: Award },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/courses", label: "Courses", icon: GraduationCap },
  { to: "/conversation", label: "AI Practice", icon: MessageCircle },
  { to: "/video-lessons", label: "Video lessons", icon: Video },
  { to: "/listening", label: "Listening", icon: Headphones },
  { to: "/pronunciation", label: "Pronunciation", icon: Mic2 },
  { to: "/vocabulary", label: "Vocabulary", icon: BookOpen },
  { to: "/grammar", label: "Grammar", icon: Volume2 },
];

const quizStepRoutes = ["name", "personalPlan", "level", "how", "learningEfficiencyFocus", "why", "goodHands1", "test"];

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/start" element={<QuizStartPage />} />
      {quizStepRoutes.map((step) => <Route key={step} path={`/${step}`} element={<AuthenticatedQuiz />} />)}
      <Route path="/quiz/*" element={<Navigate to="/start" replace />} />
      <Route path="/*" element={<Shell />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function AuthenticatedQuiz() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<"checking" | "ready" | "unauthenticated" | "error">("checking");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus("checking");
    getCurrentUser()
      .then((currentUser) => {
        if (active) {
          setUser(currentUser);
          setStatus("ready");
        }
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        if (axios.isAxiosError(requestError) && requestError.response?.status === 401) {
          setStatus("unauthenticated");
        } else {
          setError(getApiErrorMessage(requestError));
          setStatus("error");
        }
      });

    return () => {
      active = false;
    };
  }, [attempt]);

  if (status === "checking") {
    return <main className="grid min-h-screen place-items-center bg-black text-slate-400">Checking your session...</main>;
  }
  if (status === "unauthenticated") {
    return <Navigate to="/login" replace />;
  }
  if (status === "error") {
    return (
      <main className="grid min-h-screen place-items-center bg-black p-6 text-center text-white">
        <div>
          <p role="alert">{error}</p>
          <button className="mt-4 rounded-lg bg-lime-300 px-4 py-2 font-semibold text-black" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </button>
        </div>
      </main>
    );
  }
  if (!user || !user.requiresOnboarding) {
    return <Navigate to="/dashboard" replace />;
  }
  return <QuizFlow initialName={user.name} onboarding={user.onboarding} />;
}

function Shell() {
  const navigate = useNavigate();
  const location = useLocation();
  const [sessionStatus, setSessionStatus] = useState<"checking" | "authenticated" | "unauthenticated" | "error">("checking");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [sessionError, setSessionError] = useState("");
  const [sessionCheckAttempt, setSessionCheckAttempt] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    let active = true;
    setSessionStatus("checking");
    getCurrentUser()
      .then((user) => {
        if (active) {
          setCurrentUser(user);
          setSessionStatus("authenticated");
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          setSessionStatus("unauthenticated");
        } else {
          setSessionError(getApiErrorMessage(error));
          setSessionStatus("error");
        }
      });

    return () => {
      active = false;
    };
  }, [sessionCheckAttempt]);

  const signOut = async () => {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await logoutAccount();
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(getApiErrorMessage(error));
    } finally {
      setLoggingOut(false);
    }
  };

  if (sessionStatus === "checking") {
    return <main className="grid min-h-screen place-items-center text-slate-500">Checking your session...</main>;
  }
  if (sessionStatus === "unauthenticated") {
    return <Navigate to="/login" replace />;
  }
  if (sessionStatus === "error") {
    return (
      <main className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p role="alert" className="text-red-700">{sessionError}</p>
          <button className="mt-4 rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white" onClick={() => setSessionCheckAttempt((attempt) => attempt + 1)}>
            Try again
          </button>
        </div>
      </main>
    );
  }

  if (currentUser?.requiresOnboarding) {
    return <Navigate to="/start" replace />;
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="app-brand">
          <img src="/assets/lolaspeak/logo-icon.webp" alt="" />
          <span>Lola Speak</span>
        </div>
        <nav className="app-navigation" aria-label="Main navigation">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `app-navigation-link${isActive || (to === "/courses" && location.pathname.startsWith("/practice/")) ? " is-active" : ""}`}>
              <Icon size={19} aria-hidden="true" /> <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="app-sidebar-bottom">
          <NavLink to="/settings" className={({ isActive }) => `app-navigation-link${isActive ? " is-active" : ""}`}>
            <Settings size={19} aria-hidden="true" /> <span>Settings</span>
          </NavLink>
          <div className="app-account">
            <span className="app-account-avatar">{(currentUser?.onboarding.preferredName || currentUser?.name || "L").slice(0, 1).toUpperCase()}</span>
            <span className="app-account-copy">
              <strong>{currentUser?.onboarding.preferredName || currentUser?.name || "Learner"}</strong>
              <small>{currentUser?.email}</small>
            </span>
          </div>
        </div>
      </aside>
      <main className="app-main">
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard name={currentUser?.name || "Learner"} onboarding={currentUser?.onboarding} />} />
          <Route path="/challenge" element={<ChallengePage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/learning-plan" element={<LearningPlanPage name={currentUser?.name || "Learner"} onboarding={currentUser?.onboarding} />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/courses" element={<CoursesPage />} />
          <Route path="/practice/:storyId/feedback" element={<SpeakingFeedbackPage />} />
          <Route path="/practice/:storyId" element={<SpeakingPracticePage />} />
          <Route path="/conversation" element={<AiSpeakingPage />} />
          <Route path="/conversation/chat/:conversationId" element={<AiChatPage />} />
          <Route path="/video-lessons/:episodeId" element={<VideoLessonPage />} />
          <Route path="/video-lessons" element={<VideoLessonsPage />} />
          <Route path="/listening" element={<ListeningPage />} />
          <Route path="/pronunciation" element={<PronunciationPage />} />
          <Route path="/vocabulary/practice" element={<VocabularyReviewPage />} />
          <Route path="/vocabulary" element={<VocabularyPage />} />
          <Route path="/grammar/lesson/:lessonId" element={<GrammarLessonPage />} />
          <Route path="/grammar" element={<GrammarPage />} />
          <Route path="/settings" element={<SettingsPage name={currentUser?.onboarding.preferredName || currentUser?.name || "Learner"} email={currentUser?.email} />} />
        </Routes>
      </main>
      {/* The chat screen keeps the bottom-right corner for its send button. */}
      {!location.pathname.startsWith("/conversation/chat/") && (
        <div className="app-signout-wrap">
          {logoutError && <p role="alert" className="app-logout-error">{logoutError}</p>}
          <button aria-label="Sign out" disabled={loggingOut} onClick={signOut} className="app-signout">
            <LogOut size={16} aria-hidden="true" /> {loggingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}
