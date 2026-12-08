import { useState, type CSSProperties, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flame,
  Globe2,
  Headphones,
  MessageCircle,
  Mic2,
  Moon,
  Plane,
  Send,
  Search,
  Settings2,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  UserRound,
  Video,
  Volume2,
  X,
} from "lucide-react";
import type { AuthUser } from "./auth-api";
import "./dashboard.css";

const situations = [
  { title: "At the coffee shop", category: "Everyday", level: "Beginner", image: "newCover.webp", icon: Headphones },
  { title: "Your next trip", category: "Travel", level: "Beginner", image: "Speakget.webp", icon: Plane },
  { title: "The job interview", category: "Work", level: "Intermediate", image: "PersonalAiTutor.webp", icon: BriefcaseBusiness },
  { title: "Meet someone new", category: "Everyday", level: "Intermediate", image: "AISpeakingPractice.webp", icon: Mic2 },
];

const categories = ["All situations", "Everyday", "Travel", "Work"] as const;

const goalLabels: Record<string, string> = {
  travel: "Travel with confidence",
  career: "Grow your career",
  study: "Study or take an exam",
  "daily-conversation": "Everyday conversations",
};

const levelLabels: Record<string, string> = {
  beginner: "Beginner",
  elementary: "Elementary",
  intermediate: "Intermediate",
  advanced: "Advanced",
  "not-sure": "Finding my level",
};

const courseCategories = ["All stories", "Everyday", "Travel", "Work"] as const;

const courseStories = [
  { slug: "coffee-shop", title: "At the coffee shop", category: "Everyday", level: "Beginner", duration: "8 min", image: "newCover.webp", icon: Headphones, description: "Order your favorite drink and make a little conversation.", script: [{ speaker: "Mia · Barista", text: "Hi there! What can I get started for you?" }, { speaker: "Your turn", text: "Could I get a medium oat latte, please?" }, { speaker: "Mia · Barista", text: "Of course. Would you like anything else?" }, { speaker: "Your turn", text: "That’s everything, thank you." }] },
  { slug: "city-directions", title: "Find your way around", category: "Travel", level: "Beginner", duration: "7 min", image: "Speakget.webp", icon: Plane, description: "Ask for directions and get around a new city with ease.", script: [{ speaker: "Local", text: "Are you looking for somewhere in particular?" }, { speaker: "Your turn", text: "Could you tell me how to get to the station?" }, { speaker: "Local", text: "It’s just two blocks down this street." }, { speaker: "Your turn", text: "Thanks so much. Is it easy to walk there?" }] },
  { slug: "job-interview", title: "A confident interview", category: "Work", level: "Intermediate", duration: "12 min", image: "PersonalAiTutor.webp", icon: BriefcaseBusiness, description: "Make a great first impression in your next interview.", script: [{ speaker: "Interviewer", text: "Tell me a little about your experience." }, { speaker: "Your turn", text: "I’ve spent the last few years working with a creative team." }, { speaker: "Interviewer", text: "What do you enjoy most about your work?" }, { speaker: "Your turn", text: "I enjoy solving problems and learning from others." }] },
  { slug: "meet-someone-new", title: "Meet someone new", category: "Everyday", level: "Intermediate", duration: "9 min", image: "AISpeakingPractice.webp", icon: Mic2, description: "Keep a friendly conversation going from hello to goodbye.", script: [{ speaker: "Jamie", text: "Hey, I don’t think we’ve met before. I’m Jamie." }, { speaker: "Your turn", text: "Nice to meet you, Jamie. I’m Alex." }, { speaker: "Jamie", text: "What brings you here today?" }, { speaker: "Your turn", text: "I’m here to meet people and practice my English." }] },
  { slug: "hotel-check-in", title: "Check in at the hotel", category: "Travel", level: "Beginner", duration: "6 min", image: "GetFeedback.webp", icon: Globe2, description: "Check in, ask questions, and feel at home away from home.", script: [{ speaker: "Receptionist", text: "Welcome! Do you have a reservation with us?" }, { speaker: "Your turn", text: "Yes, I have a reservation under the name Alex." }, { speaker: "Receptionist", text: "Great. Could I see your ID, please?" }, { speaker: "Your turn", text: "Of course. Here you are." }] },
  { slug: "share-an-idea", title: "Share your big idea", category: "Work", level: "Advanced", duration: "10 min", image: "Improve.webp", icon: Sparkles, description: "Present your thoughts clearly in a team meeting.", script: [{ speaker: "Team lead", text: "What would you like to propose for the next launch?" }, { speaker: "Your turn", text: "I’d like to suggest a more focused campaign." }, { speaker: "Team lead", text: "How do you think we should get started?" }, { speaker: "Your turn", text: "We could begin by testing two different approaches." }] },
];

const conversationScenarios = [
  { id: "coffee-chat", title: "Coffee shop small talk", category: "Everyday", partner: "Mia", image: "AISpeakingPractice.webp", prompt: "What do you like to do on a quiet afternoon?", messages: [{ speaker: "partner", text: "Hi! Is this your first time at this coffee shop?" }, { speaker: "you", text: "It is! I’m taking a little break and practicing my English." }, { speaker: "partner", text: "That’s a lovely idea. What do you like to talk about?" }] },
  { id: "weekend-plans", title: "Talk about weekend plans", category: "Everyday", partner: "Jamie", image: "newCover.webp", prompt: "Do you have anything fun planned for this weekend?", messages: [{ speaker: "partner", text: "The week went by so quickly. Do you have plans for the weekend?" }, { speaker: "you", text: "I might visit a new place in the city." }, { speaker: "partner", text: "That sounds fun. What kind of places do you enjoy exploring?" }] },
  { id: "travel-chat", title: "Plan a day of travel", category: "Travel", partner: "Alex", image: "Speakget.webp", prompt: "What would you most like to see while you’re here?", messages: [{ speaker: "partner", text: "Welcome! How long are you staying in the city?" }, { speaker: "you", text: "I have a few days and want to see some local places." }, { speaker: "partner", text: "Great. What would you most like to see while you’re here?" }] },
  { id: "work-update", title: "Share a work update", category: "Work", partner: "Taylor", image: "PersonalAiTutor.webp", prompt: "What’s the most important update for the team?", messages: [{ speaker: "partner", text: "Let’s start with a quick project update. How are things going?" }, { speaker: "you", text: "We finished the first draft and are collecting feedback." }, { speaker: "partner", text: "Nice progress. What’s the most important next step?" }] },
];

const pronunciationWords = [
  { word: "comfortable", phonetic: "/ˈkʌmftəbəl/", focus: "Syllable stress", group: "Word stress", tip: "Keep the first syllable clear and let the middle sounds flow together naturally." },
  { word: "thought", phonetic: "/θɔːt/", focus: "The TH sound", group: "Difficult sounds", tip: "Place the tip of your tongue gently between your teeth and let the air pass." },
  { word: "world", phonetic: "/wɜːrld/", focus: "R and L sounds", group: "Difficult sounds", tip: "Move smoothly from the middle vowel into the final L without adding another syllable." },
  { word: "important", phonetic: "/ɪmˈpɔːrtənt/", focus: "Word stress", group: "Word stress", tip: "Give the second syllable the strongest beat: im-POR-tant." },
  { word: "usually", phonetic: "/ˈjuːʒuəli/", focus: "Vowel sounds", group: "Vowels", tip: "Start with a clear long U sound, then keep the last syllables light." },
  { word: "three", phonetic: "/θriː/", focus: "The TH sound", group: "Difficult sounds", tip: "Keep the TH soft, then connect it directly into the R sound." },
];

const listeningLessons = [
  { slug: "coffee-break", title: "A coffee break", category: "Everyday", level: "Beginner", duration: "3 min", summary: "Mia shares a small change her café made for regular customers.", transcript: "We used to close the café at six, but a lot of people asked for somewhere to relax after work. Now we stay open until eight on Thursdays. It’s become one of our busiest evenings, especially when the weather is warm.", question: "Why does the café stay open later on Thursdays?", options: [{ id: "a", text: "Customers wanted a place to relax after work." }, { id: "b", text: "The café has a new manager." }, { id: "c", text: "The kitchen needs more time to prepare." }], answer: "a", explanation: "Mia says customers asked for somewhere to relax after work, so the café extended its Thursday hours." },
  { slug: "station-change", title: "A change at the station", category: "Travel", level: "Beginner", duration: "4 min", summary: "Catch an important detail in a short travel announcement.", transcript: "Attention, passengers for Brighton. The 10:15 service will now leave from platform six instead of platform four. The train is running on time. Please allow a few minutes to reach the new platform.", question: "Where will the 10:15 train leave from?", options: [{ id: "a", text: "Platform four" }, { id: "b", text: "Platform six" }, { id: "c", text: "Platform ten" }], answer: "b", explanation: "The announcement says the train will leave from platform six instead of platform four." },
  { slug: "team-update", title: "A quick team update", category: "Work", level: "Intermediate", duration: "5 min", summary: "Listen for a project deadline and the next step.", transcript: "The first draft is ready, and the design team has shared a few suggestions. We’ll review those together on Wednesday. If everything looks good, I’ll send the final version to the client by Friday afternoon.", question: "When does the speaker plan to send the final version?", options: [{ id: "a", text: "Wednesday morning" }, { id: "b", text: "Thursday afternoon" }, { id: "c", text: "Friday afternoon" }], answer: "c", explanation: "The speaker plans to send the final version by Friday afternoon, after Wednesday’s review." },
  { slug: "weekend-walk", title: "A weekend walk", category: "Everyday", level: "Intermediate", duration: "4 min", summary: "Follow a friend’s plan for a quiet Saturday morning.", transcript: "I’m meeting my cousin near the old bridge at nine on Saturday. We’re going to walk along the river for about an hour, then find a place for breakfast. I’ve heard there’s a little bakery just around the corner.", question: "What will they probably do after walking?", options: [{ id: "a", text: "Visit the museum" }, { id: "b", text: "Have breakfast" }, { id: "c", text: "Meet another friend" }], answer: "b", explanation: "After the walk, they plan to find a place for breakfast." },
];

const listeningCategories = ["All topics", "Everyday", "Travel", "Work"] as const;

const videoEpisodes = [
  {
    slug: "after-first-date", title: "After the first date", category: "Everyday", level: "Beginner", duration: "2 min", speaker: "Mia", speakerImage: "maria.webp", image: "AISpeakingPractice.webp",
    description: "Two friends catch up after a first date and talk about how the evening went.",
    phrases: [{ text: "How did it go?", meaning: "A natural way to ask how an event or experience felt." }, { text: "Hit it off", meaning: "To feel an easy connection with someone right away." }],
    dialogue: [{ speaker: "Mia", text: "So, how did your date go last night?" }, { speaker: "Alex", text: "It went really well. We talked for hours." }, { speaker: "Mia", text: "Sounds like you really hit it off!" }],
    question: "What does Mia mean by “hit it off”?", options: [{ id: "a", text: "They had an easy connection." }, { id: "b", text: "They arrived at the same time." }, { id: "c", text: "They disagreed about something." }], answer: "a", explanation: "To hit it off means to like someone and connect with them easily, especially when you first meet."
  },
  {
    slug: "coffee-shop-chat", title: "A familiar face", category: "Everyday", level: "Beginner", duration: "3 min", speaker: "Elena", speakerImage: "elena.webp", image: "newCover.webp",
    description: "A regular customer and a barista share a friendly chat over coffee.",
    phrases: [{ text: "The usual?", meaning: "A friendly way to ask if someone wants their regular order." }, { text: "It’s great to see you.", meaning: "A warm greeting for someone you know." }],
    dialogue: [{ speaker: "Elena", text: "Morning! The usual today?" }, { speaker: "Customer", text: "Yes, please. It’s great to see you again." }, { speaker: "Elena", text: "You too. How was your weekend?" }],
    question: "What does Elena mean by “the usual”?", options: [{ id: "a", text: "A new drink on the menu." }, { id: "b", text: "The customer’s regular order." }, { id: "c", text: "The café’s opening time." }], answer: "b", explanation: "The usual means the order this customer often chooses."
  },
  {
    slug: "new-opportunity", title: "A new opportunity", category: "Work", level: "Intermediate", duration: "4 min", speaker: "Nina", speakerImage: "antonina.webp", image: "PersonalAiTutor.webp",
    description: "A colleague talks through an idea for an upcoming team project.",
    phrases: [{ text: "I’d love to hear more.", meaning: "A positive way to invite someone to explain an idea." }, { text: "Take a closer look", meaning: "To examine or consider something more carefully." }],
    dialogue: [{ speaker: "Nina", text: "I have an idea for the next project. Could we try a smaller launch first?" }, { speaker: "Colleague", text: "I’d love to hear more. What do you have in mind?" }, { speaker: "Nina", text: "Let’s take a closer look at the feedback from our last launch." }],
    question: "What does Nina suggest they do next?", options: [{ id: "a", text: "Review feedback from the last launch." }, { id: "b", text: "Cancel the new project." }, { id: "c", text: "Send the final plan to a client." }], answer: "a", explanation: "Nina suggests looking more carefully at feedback from the last launch."
  },
  {
    slug: "city-afternoon", title: "A day in the city", category: "Travel", level: "Beginner", duration: "3 min", speaker: "Kate", speakerImage: "ekaterina.webp", image: "Speakget.webp",
    description: "A visitor asks a local for a few ideas for a free afternoon.",
    phrases: [{ text: "What would you recommend?", meaning: "A polite way to ask someone for a suggestion." }, { text: "Just around the corner", meaning: "Very nearby, usually a short walk away." }],
    dialogue: [{ speaker: "Visitor", text: "I have a free afternoon. What would you recommend?" }, { speaker: "Kate", text: "There’s a little art gallery just around the corner." }, { speaker: "Visitor", text: "That sounds lovely. Is there a café nearby too?" }],
    question: "Where is the art gallery?", options: [{ id: "a", text: "Far outside the city." }, { id: "b", text: "Just nearby." }, { id: "c", text: "Inside the café." }], answer: "b", explanation: "Just around the corner means the gallery is nearby."
  },
];

const videoSpeakers = [
  { name: "All speakers", image: "" },
  { name: "Mia", image: "maria.webp" },
  { name: "Elena", image: "elena.webp" },
  { name: "Nina", image: "antonina.webp" },
  { name: "Kate", image: "ekaterina.webp" },
];

const learningPlanActivities = [
  { id: "listen", day: "DAY 01", title: "Tune in to everyday English", description: "Catch the main idea in a short scene.", category: "Listening", duration: "5 min", to: "/listening", icon: Headphones },
  { id: "watch", day: "DAY 02", title: "Notice a natural expression", description: "See how a phrase sounds in a real conversation.", category: "Video stories", duration: "5 min", to: "/video-lessons", icon: Video },
  { id: "words", day: "DAY 03", title: "Grow your phrase bank", description: "Review useful words and phrases for real life.", category: "Vocabulary", duration: "5 min", to: "/vocabulary", icon: BookOpen },
  { id: "grammar", day: "DAY 04", title: "Make a sentence feel natural", description: "Practice one useful grammar pattern.", category: "Grammar", duration: "8 min", to: "/grammar", icon: Sparkles },
  { id: "speak", day: "DAY 05", title: "Put it into a conversation", description: "Try a short speaking scene at your own pace.", category: "Speaking", duration: "8 min", to: "/courses", icon: Mic2 },
];

const achievements = [
  { id: "first-story", title: "First conversation", description: "Completed your first speaking story.", category: "Speaking", progress: 100, icon: Mic2, earned: true },
  { id: "word-collector", title: "Word collector", description: "Save 25 useful words or phrases.", category: "Vocabulary", progress: 68, icon: BookOpen, earned: false },
  { id: "clear-sound", title: "Clear voice", description: "Practice 10 pronunciation words.", category: "Pronunciation", progress: 40, icon: Volume2, earned: false },
  { id: "good-listener", title: "Good listener", description: "Complete 5 listening scenes.", category: "Listening", progress: 80, icon: Headphones, earned: false },
  { id: "consistent", title: "One-week rhythm", description: "Practice on 7 different days.", category: "Streak", progress: 57, icon: Flame, earned: false },
  { id: "grammar-builder", title: "Grammar builder", description: "Finish 3 short grammar lessons.", category: "Grammar", progress: 100, icon: Award, earned: true },
];

const challengeCards = [
  { id: "coffee", title: "Order a coffee", category: "Everyday", duration: "3 min", icon: Headphones, prompt: "Imagine you’re at a café in the morning.", instruction: "Say or type a complete sentence to order a drink and ask for one small change.", sample: "Could I get a medium oat latte, please—no sugar?", level: "Beginner" },
  { id: "directions", title: "Ask for directions", category: "Travel", duration: "4 min", icon: Plane, prompt: "You’re looking for the nearest train station.", instruction: "Use a polite question and include the direction you need.", sample: "Could you tell me how to get to the station?", level: "Beginner" },
  { id: "meeting", title: "Share an update", category: "Work", duration: "5 min", icon: BriefcaseBusiness, prompt: "Your team is waiting for a project update.", instruction: "Give one clear sentence about progress and one next step.", sample: "We finished the first draft, and we’ll review the feedback tomorrow.", level: "Intermediate" },
];

const progressPeriods = {
  "This week": [
    { day: "Mon", minutes: 12 }, { day: "Tue", minutes: 21 }, { day: "Wed", minutes: 8 },
    { day: "Thu", minutes: 27 }, { day: "Fri", minutes: 16 }, { day: "Sat", minutes: 34 }, { day: "Sun", minutes: 11 },
  ],
  "Last week": [
    { day: "Mon", minutes: 9 }, { day: "Tue", minutes: 15 }, { day: "Wed", minutes: 24 },
    { day: "Thu", minutes: 12 }, { day: "Fri", minutes: 19 }, { day: "Sat", minutes: 28 }, { day: "Sun", minutes: 7 },
  ],
};

const vocabularyWords = [
  { word: "Could you recommend…?", pronunciation: "kʊd juː ˌrɛkəˈmɛnd", meaning: "A polite way to ask for a suggestion", example: "Could you recommend a good place for lunch?", category: "Everyday" },
  { word: "Convenient", pronunciation: "kənˈviːniənt", meaning: "Easy to use or suitable for your needs", example: "Is there a convenient time for you to meet?", category: "Everyday" },
  { word: "Reservation", pronunciation: "ˌrɛzərˈveɪʃən", meaning: "An arrangement to keep a place for you", example: "I have a reservation under the name Lola.", category: "Travel" },
  { word: "Collaborate", pronunciation: "kəˈlæbəreɪt", meaning: "To work together with someone", example: "Our teams will collaborate on the new project.", category: "Work" },
  { word: "That works for me", pronunciation: "ðæt wɜːrks fɔːr miː", meaning: "A friendly way to agree to a plan", example: "Tuesday at ten? That works for me.", category: "Everyday" },
  { word: "Flexible", pronunciation: "ˈflɛksəbəl", meaning: "Able to change or adapt easily", example: "My schedule is flexible this week.", category: "Work" },
];

const grammarLessons = [
  { slug: "present-simple", title: "Present simple", description: "Talk about routines, habits, and everyday facts.", level: "Beginner", duration: "6 min", progress: 100, principle: "Use the present simple for routines, habits, and things that are generally true.", formula: "I / you / we / they + base verb · he / she / it + verb-s", examples: ["I take the train to work.", "She takes the train to work."], question: "Which sentence describes a regular routine?", options: [{ id: "a", text: "She take the train every morning." }, { id: "b", text: "She takes the train every morning." }, { id: "c", text: "She is take the train every morning." }], answer: "b", explanation: "With he, she, or it, add -s to most present-simple verbs: she takes." },
  { slug: "asking-questions", title: "Asking questions", description: "Build natural questions for real conversations.", level: "Beginner", duration: "8 min", progress: 55, principle: "Use do or does before the subject to ask most present-simple questions.", formula: "Do / Does + subject + base verb?", examples: ["Do you work nearby?", "Does Mia know the way?"], question: "Choose the natural question.", options: [{ id: "a", text: "Does Mia knows the way?" }, { id: "b", text: "Mia does know the way?" }, { id: "c", text: "Does Mia know the way?" }], answer: "c", explanation: "After does, use the base verb: does Mia know, not does Mia knows." },
  { slug: "past-experiences", title: "Past experiences", description: "Share stories about things that already happened.", level: "Intermediate", duration: "9 min", progress: 0, principle: "Use the past simple for finished actions and experiences in the past.", formula: "Subject + past-tense verb", examples: ["We visited the art museum.", "I tried a new café last week."], question: "Which sentence describes a finished past experience?", options: [{ id: "a", text: "We visit the art museum yesterday." }, { id: "b", text: "We visited the art museum yesterday." }, { id: "c", text: "We are visit the art museum yesterday." }], answer: "b", explanation: "Visited is the past form of visit and matches the finished time yesterday." },
  { slug: "future-plans", title: "Future plans", description: "Talk about intentions, arrangements, and possibilities.", level: "Intermediate", duration: "7 min", progress: 0, principle: "Use be going to for plans and intentions you already have.", formula: "Subject + am / is / are + going to + base verb", examples: ["I'm going to call the hotel.", "They're going to meet us at noon."], question: "Choose the sentence about an existing plan.", options: [{ id: "a", text: "I'm going call the hotel tomorrow." }, { id: "b", text: "I going to call the hotel tomorrow." }, { id: "c", text: "I'm going to call the hotel tomorrow." }], answer: "c", explanation: "Use a form of be before going to: I'm going to call." },
  { slug: "conditionals", title: "Speak with conditionals", description: "Explore possibilities and express what-if ideas.", level: "Advanced", duration: "11 min", progress: 0, principle: "Use the second conditional to imagine an unreal or unlikely situation.", formula: "If + past simple, would + base verb", examples: ["If I had more time, I would learn another language.", "If we lived closer, we would meet more often."], question: "Complete the imagined situation.", options: [{ id: "a", text: "If I have more time, I would travel." }, { id: "b", text: "If I had more time, I would travel." }, { id: "c", text: "If I had more time, I will travel." }], answer: "b", explanation: "The second conditional pairs a past-form verb with would + base verb." },
];

export function Dashboard({ name, onboarding }: { name: string; onboarding?: AuthUser["onboarding"] }) {
  const [activeCategory, setActiveCategory] = useState<(typeof categories)[number]>("All situations");
  const learnerName = onboarding?.preferredName || name;
  const visibleSituations = activeCategory === "All situations"
    ? situations
    : situations.filter((situation) => situation.category === activeCategory);

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <p className="dashboard-eyebrow">YOUR LOLA SPEAK HOME</p>
          <h1>Ready to speak, {learnerName}?</h1>
          <p className="dashboard-intro">Practice English in real situations, one conversation at a time.</p>
        </div>
        <Link className="dashboard-header-action" to="/learning-plan"><BookOpen size={17} aria-hidden="true" /> My learning plan</Link>
      </header>

      <section className="dashboard-overview">
        <article className="dashboard-lesson">
          <div className="dashboard-lesson-copy">
            <p className="dashboard-card-kicker"><Video size={15} aria-hidden="true" /> STORY-BASED SPEAKING</p>
            <h2>Step into a real conversation</h2>
            <p>Watch a short scene, speak your lines, and get friendly feedback as the story unfolds.</p>
            <Link className="dashboard-primary" to="/courses">Explore speaking stories <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
          <div className="dashboard-lesson-art" aria-hidden="true">
            <img src="/assets/lolaspeak/PersonalAiTutor.webp" alt="" />
          </div>
          <div className="dashboard-lesson-glow" aria-hidden="true" />
        </article>

        <article className="dashboard-plan">
          <div className="dashboard-section-heading">
            <div><p className="dashboard-card-kicker">MADE FOR YOU</p><h2>Your learning plan</h2></div>
            <span className="dashboard-progress-icon"><Sparkles size={19} aria-hidden="true" /></span>
          </div>
          <div className="dashboard-plan-detail">
            <span>Your goal</span>
            <strong>{goalLabels[onboarding?.learningGoal ?? ""] ?? "Build confident English"}</strong>
          </div>
          <div className="dashboard-plan-detail">
            <span>Starting level</span>
            <strong>{levelLabels[onboarding?.englishLevel ?? ""] ?? "Personalized for you"}</strong>
          </div>
          <div className="dashboard-focus-list">
            <span>Focus areas</span>
            <div>{(onboarding?.focusAreas.length ?? 0) > 0
              ? onboarding?.focusAreas.map((focus) => <span className="dashboard-focus-chip" key={focus}>{focus}</span>)
              : <span className="dashboard-focus-chip">Speaking</span>}</div>
          </div>
        </article>
      </section>

      <section className="dashboard-stories">
        <div className="dashboard-stories-heading">
          <div><p className="dashboard-card-kicker">PICK A SCENE. FIND YOUR VOICE.</p><h2>Practice for real life</h2></div>
          <Link to="/courses">View all stories <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
        <div className="dashboard-filters" aria-label="Filter speaking stories">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              className={activeCategory === category ? "is-active" : ""}
              aria-pressed={activeCategory === category}
              onClick={() => setActiveCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>
        <div className="dashboard-story-grid">
          {visibleSituations.map(({ title, category, level, image, icon: Icon }) => (
            <Link className="dashboard-story-card" to="/courses" key={title}>
              <span className="dashboard-story-image"><img src={`/assets/lolaspeak/${image}`} alt="" /><span className="dashboard-story-play"><Icon size={18} aria-hidden="true" /></span></span>
              <span className="dashboard-story-info">
                <span className="dashboard-story-meta">{category}<span aria-hidden="true">·</span>{level}</span>
                <strong>{title}</strong>
                <span className="dashboard-story-link">Start speaking <ArrowRight size={14} aria-hidden="true" /></span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="dashboard-practice-row">
        <Link className="dashboard-practice-card" to="/conversation">
          <span className="dashboard-practice-icon"><MessageCircle size={19} aria-hidden="true" /></span>
          <span><strong>Talk with an AI partner</strong><small>Try a relaxed, guided conversation</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link className="dashboard-practice-card" to="/pronunciation">
          <span className="dashboard-practice-icon"><Volume2 size={19} aria-hidden="true" /></span>
          <span><strong>Build clear pronunciation</strong><small>Listen, repeat, and improve your sound</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link className="dashboard-practice-card" to="/listening">
          <span className="dashboard-practice-icon"><Headphones size={19} aria-hidden="true" /></span>
          <span><strong>Practice listening</strong><small>Catch key details in everyday English</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link className="dashboard-practice-card" to="/video-lessons">
          <span className="dashboard-practice-icon"><Video size={19} aria-hidden="true" /></span>
          <span><strong>Learn from video stories</strong><small>Explore expressions in real situations</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link className="dashboard-practice-card" to="/challenge">
          <span className="dashboard-practice-icon"><Flame size={19} aria-hidden="true" /></span>
          <span><strong>Take today’s challenge</strong><small>Complete one short real-life response</small></span>
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}

export function LearningPlanPage({ name, onboarding }: { name: string; onboarding?: AuthUser["onboarding"] }) {
  const [completedActivities, setCompletedActivities] = useState<string[]>([]);
  const learnerName = onboarding?.preferredName || name;
  const goal = goalLabels[onboarding?.learningGoal ?? ""] ?? "Build confident English";
  const level = levelLabels[onboarding?.englishLevel ?? ""] ?? "Personalized for you";
  const completedCount = completedActivities.length;

  const toggleActivity = (activityId: string) => {
    setCompletedActivities((current) => current.includes(activityId)
      ? current.filter((id) => id !== activityId)
      : [...current, activityId]);
  };

  return (
    <div className="dashboard-page learning-page learning-plan-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">YOUR PERSONAL LEARNING PATH</p><h1>A steady plan, {learnerName}</h1><p className="dashboard-intro">Small, flexible sessions that bring your English goals into everyday practice.</p></div>
        <Link className="dashboard-header-action" to="/dashboard"><ChevronLeft size={16} aria-hidden="true" /> Back to dashboard</Link>
      </header>

      <section className="learning-plan-overview">
        <article className="learning-plan-welcome">
          <p className="dashboard-card-kicker"><Sparkles size={14} aria-hidden="true" /> YOUR STARTING POINT</p>
          <h2>Built around what matters to you.</h2>
          <p>Use your goal as a guide, then move between listening, words, grammar, and speaking whenever it suits your day.</p>
          <div className="learning-plan-progress">
            <div><span>THIS WEEK’S SAMPLE ROUTINE</span><strong>{completedCount} <small>/ {learningPlanActivities.length} checked</small></strong></div>
            <span className="learning-plan-progress-track"><i style={{ width: `${(completedCount / learningPlanActivities.length) * 100}%` }} /></span>
          </div>
        </article>
        <article className="learning-plan-profile">
          <div className="learning-plan-profile-heading"><span className="dashboard-card-kicker">YOUR LEARNING PROFILE</span><span className="learning-plan-profile-icon"><Target size={18} aria-hidden="true" /></span></div>
          <div className="learning-plan-profile-item"><span>Your goal</span><strong>{goal}</strong></div>
          <div className="learning-plan-profile-item"><span>Starting level</span><strong>{level}</strong></div>
          <div className="learning-plan-focus"><span>Focus areas</span><div>{(onboarding?.focusAreas.length ?? 0) > 0
            ? onboarding?.focusAreas.map((focus) => <span className="dashboard-focus-chip" key={focus}>{focus}</span>)
            : <span className="dashboard-focus-chip">Speaking</span>}</div></div>
        </article>
      </section>

      <section className="learning-plan-routine">
        <div className="learning-section-heading"><div><p className="dashboard-card-kicker">A FLEXIBLE STARTER ROUTINE</p><h2>Five short steps for your week</h2><p>Move at your own pace. Choose any activity whenever you’re ready.</p></div><span className="learning-plan-routine-count">5 activities</span></div>
        <div className="learning-plan-activity-list">
          {learningPlanActivities.map(({ id, day, title, description, category, duration, to, icon: Icon }) => {
            const isComplete = completedActivities.includes(id);
            return <article className={`learning-plan-activity${isComplete ? " is-complete" : ""}`} key={id}>
              <span className="learning-plan-day">{day}</span>
              <span className="learning-plan-activity-icon"><Icon size={18} aria-hidden="true" /></span>
              <span className="learning-plan-activity-copy"><span>{category} <i>·</i> {duration}</span><strong>{title}</strong><small>{description}</small></span>
              <Link className="learning-plan-start-link" to={to}>{isComplete ? "Review" : "Open"} <ArrowRight size={14} aria-hidden="true" /></Link>
              <button type="button" className="learning-plan-check-button" aria-pressed={isComplete} onClick={() => toggleActivity(id)}>{isComplete ? <><CheckCircle2 size={16} aria-hidden="true" /> Done</> : <><Check size={16} aria-hidden="true" /> Mark done</>}</button>
            </article>;
          })}
        </div>
        <p className="learning-plan-note"><Sparkles size={14} aria-hidden="true" /> This starter routine and its checkmarks are a UI preview only; activity isn’t saved.</p>
      </section>
    </div>
  );
}

export function AchievementsPage() {
  const [activeCategory, setActiveCategory] = useState("All");
  const categories = ["All", "Earned", "In progress"];
  const visibleAchievements = achievements.filter((item) => {
    if (activeCategory === "Earned") return item.earned;
    if (activeCategory === "In progress") return !item.earned;
    return true;
  });

  return (
    <div className="dashboard-page learning-page achievements-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">MILESTONES THAT MATTER</p><h1>Your English is becoming visible</h1><p className="dashboard-intro">Every small practice moment adds up to confidence you can keep.</p></div>
        <div className="achievements-earned-chip"><Award size={17} aria-hidden="true" /><span><strong>2 earned</strong><small>of 6 milestones</small></span></div>
      </header>

      <section className="achievements-hero">
        <div className="achievements-hero-copy">
          <p className="dashboard-card-kicker"><Sparkles size={14} aria-hidden="true" /> YOUR CURRENT MOMENTUM</p>
          <h2>One week of showing up.</h2>
          <p>You’ve built a sample practice rhythm across speaking, listening, and vocabulary. Keep the next milestone close.</p>
          <Link className="dashboard-primary" to="/challenge">Take today’s challenge <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
        <div className="achievements-hero-art" aria-hidden="true">
          <span className="achievement-hero-ring achievement-hero-ring-one" />
          <span className="achievement-hero-ring achievement-hero-ring-two" />
          <span className="achievement-hero-badge"><Award size={34} aria-hidden="true" /></span>
          <span className="achievement-hero-star achievement-hero-star-one"><Star size={12} /></span>
          <span className="achievement-hero-star achievement-hero-star-two"><Sparkles size={13} /></span>
        </div>
      </section>

      <section className="achievements-section">
        <div className="learning-section-heading">
          <div><p className="dashboard-card-kicker">YOUR MILESTONE SHELF</p><h2>Celebrate the progress you can see</h2><p>Earned badges are ready; the next steps stay visible too.</p></div>
          <div className="achievements-filter-row" aria-label="Filter achievements">
            {categories.map((category) => <button type="button" key={category} className={activeCategory === category ? "is-active" : ""} aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)}>{category}</button>)}
          </div>
        </div>
        <div className="achievement-grid">
          {visibleAchievements.map((item) => {
            const AchievementIcon = item.icon;
            return <article className={`achievement-card${item.earned ? " is-earned" : ""}`} key={item.id}>
              <span className="achievement-card-status">{item.earned ? <><CheckCircle2 size={13} aria-hidden="true" /> Earned</> : "In progress"}</span>
              <span className="achievement-badge"><span className="achievement-badge-ring" /><AchievementIcon size={27} aria-hidden="true" /></span>
              <span className="achievement-card-category">{item.category}</span>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <div className="achievement-progress"><div><span>Progress</span><strong>{item.progress}%</strong></div><span className="achievement-progress-track"><i style={{ width: `${item.progress}%` }} /></span></div>
            </article>;
          })}
        </div>
        {visibleAchievements.length === 0 && <div className="learning-empty">No achievements match this filter.</div>}
        <p className="achievements-local-note"><Sparkles size={14} aria-hidden="true" /> Sample achievement data for UI preview; real milestones are not connected.</p>
      </section>
    </div>
  );
}

export function NotificationsPage() {
  const [activeFilter, setActiveFilter] = useState<"All" | "Unread" | "Practice" | "Milestones">("All");
  const [readIds, setReadIds] = useState<string[]>([]);
  const notifications = [
    { id: "challenge", title: "Your daily challenge is ready", body: "Try one short speaking response before the day gets busy.", category: "Practice" as const, time: "10 min ago", icon: Flame, to: "/challenge", unread: true },
    { id: "listening", title: "A little listening practice?", body: "Your next 3-minute scene is waiting in the listening library.", category: "Practice" as const, time: "1 hour ago", icon: Headphones, to: "/listening", unread: true },
    { id: "milestone", title: "New milestone: First conversation", body: "You completed your first speaking story. That’s a real step forward.", category: "Milestones" as const, time: "Yesterday", icon: Award, to: "/achievements", unread: true },
    { id: "vocabulary", title: "Words are ready to review", body: "Five useful everyday phrases are waiting for another look.", category: "Practice" as const, time: "Yesterday", icon: BookOpen, to: "/vocabulary", unread: false },
    { id: "plan", title: "Continue your learning plan", body: "Today’s plan has room for one short grammar or video lesson.", category: "Practice" as const, time: "2 days ago", icon: Target, to: "/learning-plan", unread: false },
  ];
  const visibleNotifications = notifications.filter((item) => {
    if (activeFilter === "Unread") return item.unread && !readIds.includes(item.id);
    if (activeFilter === "Practice") return item.category === "Practice";
    if (activeFilter === "Milestones") return item.category === "Milestones";
    return true;
  });

  const markRead = (id: string) => setReadIds((current) => current.includes(id) ? current : [...current, id]);
  const unreadCount = notifications.filter((item) => item.unread && !readIds.includes(item.id)).length;

  return (
    <div className="dashboard-page learning-page notifications-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">YOUR LEARNING UPDATES</p><h1>What’s new, at a glance</h1><p className="dashboard-intro">Small reminders and useful next steps for your English practice.</p></div>
        <button type="button" className="notifications-mark-all" disabled={unreadCount === 0} onClick={() => setReadIds(notifications.filter((item) => item.unread).map((item) => item.id))}>
          <CheckCheck size={16} aria-hidden="true" /> {unreadCount === 0 ? "All caught up" : "Mark all as read"}
        </button>
      </header>

      <div className="notifications-layout">
        <main className="notifications-main">
          <section className="notifications-panel">
            <div className="notifications-panel-heading">
              <div><p className="dashboard-card-kicker">NOTIFICATION CENTER</p><h2>{activeFilter === "All" ? "Recent updates" : activeFilter}</h2></div>
              <span className="notifications-unread-count">{unreadCount} unread</span>
            </div>
            <div className="notifications-filter-row" aria-label="Filter notifications">
              {(["All", "Unread", "Practice", "Milestones"] as const).map((filter) => <button type="button" key={filter} className={activeFilter === filter ? "is-active" : ""} aria-pressed={activeFilter === filter} onClick={() => setActiveFilter(filter)}>{filter}</button>)}
            </div>
            <div className="notifications-list">
              {visibleNotifications.map((item) => {
                const NotificationIcon = item.icon;
                const isUnread = item.unread && !readIds.includes(item.id);
                return <article className={`notification-row${isUnread ? " is-unread" : ""}`} key={item.id}>
                  <span className="notification-icon"><NotificationIcon size={17} aria-hidden="true" /></span>
                  <span className="notification-copy"><span><strong>{item.title}</strong>{isUnread && <i aria-label="Unread" />}</span><p>{item.body}</p><small>{item.category} · {item.time}</small></span>
                  <span className="notification-actions">
                    <Link to={item.to} onClick={() => markRead(item.id)}>Open <ArrowRight size={13} aria-hidden="true" /></Link>
                    {isUnread && <button type="button" aria-label={`Mark ${item.title} as read`} onClick={() => markRead(item.id)}><Check size={14} aria-hidden="true" /></button>}
                  </span>
                </article>;
              })}
              {visibleNotifications.length === 0 && <div className="notifications-empty"><CheckCircle2 size={24} aria-hidden="true" /><strong>You’re all caught up.</strong><p>New practice and milestone updates will appear here.</p></div>}
            </div>
          </section>
        </main>

        <aside className="notifications-aside">
          <section className="notifications-summary-card">
            <p className="dashboard-card-kicker">TODAY</p>
            <h2>Keep one small moment.</h2>
            <p>One challenge, phrase, or listening scene is enough to move your English forward.</p>
            <Link className="dashboard-primary" to="/challenge">Start a challenge <ArrowRight size={16} aria-hidden="true" /></Link>
          </section>
          <section className="notifications-preferences-card"><span><Bell size={17} aria-hidden="true" /></span><div><strong>Practice reminders</strong><p>Reminder settings are available in your preferences.</p></div><Link to="/settings" aria-label="Open notification settings"><ChevronRight size={16} aria-hidden="true" /></Link></section>
        </aside>
      </div>
      <p className="notifications-local-note"><Sparkles size={14} aria-hidden="true" /> Sample notification data; read states stay local to this page preview.</p>
    </div>
  );
}

export function ChallengePage() {
  const [activeChallengeId, setActiveChallengeId] = useState(challengeCards[0].id);
  const [response, setResponse] = useState("");
  const [completedChallenges, setCompletedChallenges] = useState<string[]>([]);
  const challenge = challengeCards.find((item) => item.id === activeChallengeId) ?? challengeCards[0];
  const ChallengeIcon = challenge.icon;
  const isComplete = completedChallenges.includes(challenge.id);

  const selectChallenge = (challengeId: string) => {
    setActiveChallengeId(challengeId);
    setResponse("");
  };

  const finishChallenge = (event: FormEvent) => {
    event.preventDefault();
    if (!response.trim()) return;
    setCompletedChallenges((current) => current.includes(challenge.id) ? current : [...current, challenge.id]);
  };

  return (
    <div className="dashboard-page learning-page challenge-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">TODAY’S SMALL SPEAKING CHALLENGE</p><h1>Use English before the day gets busy</h1><p className="dashboard-intro">Choose one real-life moment and turn it into a short, useful response.</p></div>
        <div className="challenge-day-chip"><Flame size={17} aria-hidden="true" /><span><strong>3 day</strong><small>sample streak</small></span></div>
      </header>

      <section className="challenge-feature">
        <div className="challenge-feature-copy">
          <p className="dashboard-card-kicker"><Sparkles size={14} aria-hidden="true" /> CHALLENGE OF THE DAY</p>
          <h2>{challenge.title}</h2>
          <p>{challenge.prompt}</p>
          <div className="challenge-feature-meta"><span>{challenge.level}</span><span><Clock3 size={14} aria-hidden="true" /> {challenge.duration}</span></div>
        </div>
        <div className="challenge-feature-art" aria-hidden="true">
          <span className="challenge-art-ring challenge-art-ring-one" />
          <span className="challenge-art-ring challenge-art-ring-two" />
          <span className="challenge-art-icon"><ChallengeIcon size={31} aria-hidden="true" /></span>
          <span className="challenge-art-spark challenge-art-spark-one"><Star size={12} /></span>
          <span className="challenge-art-spark challenge-art-spark-two"><Sparkles size={13} /></span>
        </div>
      </section>

      <div className="challenge-layout">
        <main className="challenge-main">
          <section className="challenge-prompt-card">
            <div className="challenge-section-heading"><div><p className="dashboard-card-kicker">YOUR ONE-MINUTE MISSION</p><h2>Make a natural response</h2></div><span>{completedChallenges.length}/{challengeCards.length} done</span></div>
            <p className="challenge-instruction">{challenge.instruction}</p>

            {isComplete ? <div className="challenge-complete" role="status">
              <span><CheckCircle2 size={22} aria-hidden="true" /></span>
              <p className="dashboard-card-kicker">CHALLENGE COMPLETE</p>
              <h3>That sentence is ready to use.</h3>
              <p>Here’s a sample response:</p>
              <blockquote>{challenge.sample}</blockquote>
              <button type="button" className="challenge-secondary-button" onClick={() => selectChallenge(challengeCards[(challengeCards.findIndex((item) => item.id === challenge.id) + 1) % challengeCards.length].id)}>Try another challenge <ArrowRight size={15} aria-hidden="true" /></button>
            </div> : <form className="challenge-response-form" onSubmit={finishChallenge}>
              <label htmlFor="challenge-response">Your response</label>
              <textarea id="challenge-response" value={response} onChange={(event) => setResponse(event.target.value)} placeholder="Write or say your sentence here…" rows={5} />
              <div className="challenge-response-footer"><span>{response.trim().length} characters</span><button type="submit" className="dashboard-primary" disabled={!response.trim()}><Check size={16} aria-hidden="true" /> Complete challenge</button></div>
            </form>}
          </section>

          <p className="challenge-local-note"><Sparkles size={14} aria-hidden="true" /> This daily challenge uses local UI state only. Speaking and response saving aren’t connected.</p>
        </main>

        <aside className="challenge-library">
          <section className="challenge-library-card">
            <div className="challenge-library-heading"><div><p className="dashboard-card-kicker">PICK TODAY’S MOMENT</p><h2>Quick challenges</h2></div><span>{challengeCards.length}</span></div>
            <div className="challenge-list">
              {challengeCards.map((item, index) => {
                const ChallengeIcon = item.icon;
                const complete = completedChallenges.includes(item.id);
                return <button type="button" key={item.id} className={`challenge-list-item${item.id === challenge.id ? " is-selected" : ""}`} aria-pressed={item.id === challenge.id} onClick={() => selectChallenge(item.id)}>
                  <span className="challenge-list-index">{complete ? <Check size={14} aria-label="Complete" /> : String(index + 1).padStart(2, "0")}</span>
                  <span className="challenge-list-copy"><small>{item.category} · {item.duration}</small><strong>{item.title}</strong></span>
                  <ChallengeIcon size={16} aria-hidden="true" />
                </button>;
              })}
            </div>
          </section>
          <section className="challenge-tip-card"><span><Target size={17} aria-hidden="true" /></span><p className="dashboard-card-kicker">A SMALL TIP</p><strong>Keep it clear, not perfect.</strong><p>One complete thought with a calm pace is more useful than trying to add too much detail.</p></section>
        </aside>
      </div>
    </div>
  );
}

export function CoursesPage() {
  const [activeCategory, setActiveCategory] = useState<(typeof courseCategories)[number]>("All stories");
  const [search, setSearch] = useState("");
  const [previewStory, setPreviewStory] = useState<(typeof courseStories)[number] | null>(null);
  const visibleStories = courseStories.filter((story) => {
    const matchesCategory = activeCategory === "All stories" || story.category === activeCategory;
    const matchesSearch = `${story.title} ${story.description} ${story.category}`.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  });
  const PreviewIcon = previewStory?.icon;

  return (
    <div className="dashboard-page learning-page">
      <header className="dashboard-header learning-page-header">
        <div>
          <p className="dashboard-eyebrow">SPEAKING STORY LIBRARY</p>
          <h1>Find your next moment to speak</h1>
          <p className="dashboard-intro">Step into everyday scenes and practice the words you’ll use in real life.</p>
        </div>
        <Link className="dashboard-header-action" to="/dashboard"><Target size={17} aria-hidden="true" /> Your learning home</Link>
      </header>

      <section className="courses-feature">
        <img src="/assets/lolaspeak/newCover.webp" alt="" />
        <div className="courses-feature-shade" />
        <div className="courses-feature-copy">
          <span className="courses-feature-tag"><Sparkles size={14} aria-hidden="true" /> A GOOD PLACE TO START</span>
          <h2>Small conversations.<br />Big confidence.</h2>
          <p>Pick a scene, listen to how it sounds, then try it out loud at your own pace.</p>
          <a className="dashboard-primary" href="#speaking-stories">Explore the stories <ArrowRight size={17} aria-hidden="true" /></a>
        </div>
        <div className="courses-feature-note"><Video size={15} aria-hidden="true" /> Short, guided speaking practice</div>
      </section>

      <section className="learning-section" id="speaking-stories">
        <div className="learning-section-heading">
          <div><p className="dashboard-card-kicker">CHOOSE YOUR SCENE</p><h2>Stories for real life</h2><p>Practice one useful conversation at a time.</p></div>
          <label className="learning-search">
            <Search size={17} aria-hidden="true" />
            <input aria-label="Search stories" placeholder="Search situations" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
        </div>
        <div className="learning-filter-row" aria-label="Filter stories">
          {courseCategories.map((category) => <button key={category} className={activeCategory === category ? "is-active" : ""} type="button" aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)}>{category}</button>)}
          <span className="learning-result-count">{visibleStories.length} {visibleStories.length === 1 ? "story" : "stories"}</span>
        </div>
        {visibleStories.length > 0 ? (
          <div className="course-story-grid">
            {visibleStories.map((story) => {
              const { title, category, level, duration, image, icon: Icon, description } = story;
              return <article className="course-story-card" key={title}>
                <div className="course-story-cover"><img src={`/assets/lolaspeak/${image}`} alt="" /><span className="course-story-category"><Icon size={13} aria-hidden="true" /> {category}</span><span className="course-story-duration"><Clock3 size={13} aria-hidden="true" /> {duration}</span></div>
                <div className="course-story-copy"><div className="course-story-level">{level}<span>·</span> Guided speaking</div><h3>{title}</h3><p>{description}</p><button type="button" className="course-story-cta" onClick={() => setPreviewStory(story)}>Preview story <ArrowRight size={15} aria-hidden="true" /></button></div>
              </article>;
            })}
          </div>
        ) : <div className="learning-empty">No stories match that search. Try another word or category.</div>}
      </section>
      {previewStory && PreviewIcon && <div className="story-preview-backdrop" role="presentation" onClick={() => setPreviewStory(null)}>
        <section className="story-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="story-preview-title" onClick={(event) => event.stopPropagation()}>
          <div className="story-preview-cover"><img src={`/assets/lolaspeak/${previewStory.image}`} alt="" /><span className="story-preview-category"><PreviewIcon size={14} aria-hidden="true" /> {previewStory.category} · {previewStory.level}</span><button type="button" aria-label="Close preview" onClick={() => setPreviewStory(null)}><X size={18} /></button></div>
          <div className="story-preview-copy"><p className="dashboard-card-kicker">A QUICK LOOK INSIDE</p><h2 id="story-preview-title">{previewStory.title}</h2><p>{previewStory.description}</p><div className="story-preview-details"><span><Clock3 size={15} aria-hidden="true" /> About {previewStory.duration}</span><span><Mic2 size={15} aria-hidden="true" /> Speak at your own pace</span></div><Link className="dashboard-primary story-preview-link" to={`/practice/${previewStory.slug}`}>Open practice room <ArrowRight size={16} aria-hidden="true" /></Link></div>
        </section>
      </div>}
    </div>
  );
}

export function VideoLessonsPage() {
  const [activeSpeaker, setActiveSpeaker] = useState("All speakers");
  const [activeEpisodeSlug, setActiveEpisodeSlug] = useState(videoEpisodes[0].slug);
  const [previewRequested, setPreviewRequested] = useState(false);
  const activeEpisode = videoEpisodes.find((episode) => episode.slug === activeEpisodeSlug) ?? videoEpisodes[0];
  const visibleEpisodes = videoEpisodes.filter((episode) => activeSpeaker === "All speakers" || episode.speaker === activeSpeaker);

  const selectEpisode = (slug: string) => {
    setActiveEpisodeSlug(slug);
    setPreviewRequested(false);
  };

  const selectSpeaker = (speaker: string) => {
    setActiveSpeaker(speaker);
    const firstEpisode = speaker === "All speakers"
      ? videoEpisodes[0]
      : videoEpisodes.find((episode) => episode.speaker === speaker);
    if (firstEpisode) selectEpisode(firstEpisode.slug);
  };

  return (
    <div className="dashboard-page learning-page video-lessons-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">LEARN THROUGH REAL CONVERSATIONS</p><h1>Watch, notice, and find your words</h1><p className="dashboard-intro">Explore short video stories and pick up natural expressions in context.</p></div>
        <span className="practice-preview-badge"><Video size={15} aria-hidden="true" /> VIDEO LESSONS PREVIEW</span>
      </header>

      <section className="video-feature-card">
        <div className="video-feature-poster">
          <img src={`/assets/lolaspeak/${activeEpisode.image}`} alt="" />
          <span className="video-poster-shade" />
          <span className="video-poster-label"><Video size={14} aria-hidden="true" /> STORY PREVIEW</span>
          <button type="button" className="video-play-button" aria-label={`Play ${activeEpisode.title} video preview`} onClick={() => setPreviewRequested(true)}><Video size={20} aria-hidden="true" /><span>Play preview</span></button>
          <span className="video-poster-duration"><Clock3 size={13} aria-hidden="true" /> {activeEpisode.duration}</span>
        </div>
        <div className="video-feature-copy">
          <p className="dashboard-card-kicker"><Sparkles size={14} aria-hidden="true" /> FEATURED STORY</p>
          <h2>{activeEpisode.title}</h2>
          <p>{activeEpisode.description}</p>
          <div className="video-speaker-label"><img src={`/assets/lolaspeak/${activeEpisode.speakerImage}`} alt="" /><span><small>CONVERSATION PARTNER</small><strong>{activeEpisode.speaker}</strong></span><span className="video-speaker-level">{activeEpisode.level}</span></div>
          <div className="video-expression-list"><span>EXPRESSIONS TO NOTICE</span><div>{activeEpisode.phrases.map((phrase) => <span key={phrase.text}>{phrase.text}</span>)}</div></div>
          {previewRequested && <p className="video-preview-notice" role="status">Video playback isn’t connected in this UI preview. You can explore the story and expressions below.</p>}
          <Link className="dashboard-primary video-open-lesson" to={`/video-lessons/${activeEpisode.slug}`}>Open full lesson <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </section>

      <section className="video-speakers-section">
        <div className="learning-section-heading"><div><p className="dashboard-card-kicker">CHOOSE A CONVERSATION PARTNER</p><h2>Find a voice you enjoy</h2><p>Browse short scenes by speaker and situation.</p></div></div>
        <div className="video-speaker-filters" aria-label="Filter by conversation partner">
          {videoSpeakers.map((speaker) => <button key={speaker.name} type="button" className={`video-speaker-filter${activeSpeaker === speaker.name ? " is-active" : ""}`} aria-pressed={activeSpeaker === speaker.name} onClick={() => selectSpeaker(speaker.name)}>
            {speaker.image ? <img src={`/assets/lolaspeak/${speaker.image}`} alt="" /> : <span className="video-all-speakers-icon"><Video size={17} aria-hidden="true" /></span>}
            <span>{speaker.name}</span>
          </button>)}
        </div>
      </section>

      <section className="video-library-section">
        <div className="learning-section-heading"><div><p className="dashboard-card-kicker">SHORT VIDEO STORIES</p><h2>Choose what to watch</h2><p>{visibleEpisodes.length} {visibleEpisodes.length === 1 ? "story" : "stories"} to explore</p></div></div>
        <div className="video-episode-grid">
          {visibleEpisodes.map((episode) => <button type="button" className={`video-episode-card${episode.slug === activeEpisode.slug ? " is-selected" : ""}`} aria-pressed={episode.slug === activeEpisode.slug} key={episode.slug} onClick={() => selectEpisode(episode.slug)}>
            <span className="video-episode-cover"><img src={`/assets/lolaspeak/${episode.image}`} alt="" /><span className="video-episode-play"><Video size={16} aria-hidden="true" /></span><span className="video-episode-duration">{episode.duration}</span></span>
            <span className="video-episode-copy"><span>{episode.category} <i>·</i> {episode.level}</span><strong>{episode.title}</strong><small>With {episode.speaker}</small></span>
          </button>)}
        </div>
        <p className="video-preview-footnote"><Sparkles size={14} aria-hidden="true" /> Video and audio playback are not connected in this preview.</p>
      </section>
    </div>
  );
}

export function VideoLessonPage() {
  const { episodeId } = useParams();
  const episode = videoEpisodes.find((item) => item.slug === episodeId);
  const [previewRequested, setPreviewRequested] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [completed, setCompleted] = useState(false);

  if (!episode) {
    return <Navigate to="/video-lessons" replace />;
  }

  const isCorrect = selectedAnswer === episode.answer;

  return (
    <div className="dashboard-page learning-page video-lesson-page">
      <nav className="practice-breadcrumb" aria-label="Breadcrumb"><Link to="/video-lessons">Video lessons</Link><ChevronRight size={14} aria-hidden="true" /><span>{episode.title}</span></nav>
      <header className="video-lesson-header">
        <div><p className="dashboard-eyebrow">{episode.category.toUpperCase()} VIDEO STORY</p><h1>{episode.title}</h1><p>{episode.description}</p></div>
        <div className="practice-page-meta"><span>{episode.level}</span><span><Clock3 size={14} aria-hidden="true" /> {episode.duration}</span></div>
      </header>

      <div className="video-lesson-layout">
        <main className="video-lesson-main">
          <section className="video-lesson-player">
            <img src={`/assets/lolaspeak/${episode.image}`} alt="" />
            <span className="video-lesson-player-shade" />
            <span className="video-lesson-player-label"><Video size={14} aria-hidden="true" /> VIDEO PREVIEW</span>
            <button type="button" className="video-play-button" aria-label={`Play ${episode.title} video preview`} onClick={() => setPreviewRequested(true)}><Video size={20} aria-hidden="true" /><span>Play video preview</span></button>
            <span className="video-poster-duration"><Clock3 size={13} aria-hidden="true" /> {episode.duration}</span>
          </section>
          {previewRequested && <p className="video-lesson-playback-note" role="status">Video playback isn’t connected in this UI preview. Read the sample dialogue below to explore this scene.</p>}

          <section className="video-lesson-dialogue" id="video-dialogue">
            <div className="video-lesson-section-heading"><div><p className="dashboard-card-kicker">FOLLOW THE SCENE</p><h2>Sample dialogue</h2></div><span>TEXT PREVIEW</span></div>
            <div className="video-dialogue-list">
              {episode.dialogue.map((line, index) => <div className={`video-dialogue-line${line.speaker === episode.speaker ? " is-featured-speaker" : ""}`} key={`${line.speaker}-${index}`}>
                <span>{line.speaker === episode.speaker ? episode.speaker.slice(0, 1) : line.speaker.slice(0, 1)}</span><div><small>{line.speaker}</small><p>{line.text}</p></div>
              </div>)}
            </div>
          </section>

          <section className="video-lesson-phrases">
            <div className="video-lesson-section-heading"><div><p className="dashboard-card-kicker">LANGUAGE TO TAKE WITH YOU</p><h2>Useful expressions</h2></div><Link to="/vocabulary">Explore vocabulary <ArrowRight size={14} aria-hidden="true" /></Link></div>
            <div className="video-lesson-phrase-grid">{episode.phrases.map((phrase) => <article className="video-lesson-phrase-card" key={phrase.text}><strong>{phrase.text}</strong><p>{phrase.meaning}</p></article>)}</div>
          </section>

          <section className="video-lesson-quiz" id="video-check">
            {completed ? <div className="video-lesson-complete"><span><CheckCircle2 size={22} aria-hidden="true" /></span><p className="dashboard-card-kicker">LESSON COMPLETE</p><h2>You caught the meaning.</h2><p>This sample lesson is complete for this visit. Your progress isn’t saved.</p><Link className="dashboard-primary" to="/video-lessons">Choose another story <ArrowRight size={16} aria-hidden="true" /></Link></div> : <>
              <div className="video-lesson-section-heading"><div><p className="dashboard-card-kicker">QUICK CHECK</p><h2>What did you understand?</h2></div><span>01 QUESTION</span></div>
              <p className="video-lesson-question">{episode.question}</p>
              <div className="video-lesson-answer-list" role="group" aria-label="Answer choices">
                {episode.options.map((option) => <button key={option.id} type="button" className={`video-lesson-answer${selectedAnswer === option.id ? " is-selected" : ""}${checked && option.id === episode.answer ? " is-correct" : ""}`} aria-pressed={selectedAnswer === option.id} onClick={() => { setSelectedAnswer(option.id); setChecked(false); }}>
                  <span>{option.id.toUpperCase()}</span><strong>{option.text}</strong>{checked && option.id === episode.answer && <CheckCircle2 size={17} aria-label="Correct answer" />}
                </button>)}
              </div>
              {checked && <div className={`video-lesson-feedback${isCorrect ? " is-correct" : " is-incorrect"}`} role="status"><strong>{isCorrect ? "Exactly." : "Not quite. Look for the key phrase."}</strong><p>{isCorrect ? episode.explanation : "Review the dialogue and expressions, then try again."}</p></div>}
              {checked && isCorrect
                ? <button className="dashboard-primary video-lesson-check-button" type="button" onClick={() => setCompleted(true)}>Finish this lesson <Check size={16} aria-hidden="true" /></button>
                : <button className="dashboard-primary video-lesson-check-button" type="button" disabled={!selectedAnswer} onClick={() => setChecked(true)}>Check my answer <ArrowRight size={16} aria-hidden="true" /></button>}
            </>}
          </section>
          <p className="video-lesson-local-note"><Sparkles size={14} aria-hidden="true" /> Video and audio playback aren’t connected; answers are local to this preview.</p>
        </main>

        <aside className="video-lesson-aside">
          <section className="video-lesson-coach-card">
            <div className="video-lesson-coach"><img src={`/assets/lolaspeak/${episode.speakerImage}`} alt="" /><span><small>YOUR CONVERSATION PARTNER</small><strong>{episode.speaker}</strong></span></div>
            <p className="dashboard-card-kicker">A SIMPLE WAY TO PRACTICE</p>
            <div className="video-lesson-mini-steps"><a href="#video-dialogue"><span>01</span> Follow the scene <ChevronRight size={14} aria-hidden="true" /></a><a href="#video-check"><span>02</span> Check what you heard <ChevronRight size={14} aria-hidden="true" /></a></div>
            <p className="video-lesson-coach-tip"><Sparkles size={14} aria-hidden="true" /> Notice one expression you could use in your own conversation.</p>
          </section>
          <Link className="video-lesson-back-link" to="/video-lessons"><ChevronLeft size={15} aria-hidden="true" /> Back to video library</Link>
        </aside>
      </div>
    </div>
  );
}

export function SpeakingPracticePage() {
  const { storyId } = useParams();
  const story = courseStories.find((item) => item.slug === storyId);
  const navigate = useNavigate();
  const [activeLine, setActiveLine] = useState(1);
  const [practicedLines, setPracticedLines] = useState<number[]>([]);

  if (!story) {
    return <Navigate to="/courses" replace />;
  }

  const userLineIndexes = story.script.flatMap((line, index) => line.speaker === "Your turn" ? [index] : []);
  const focusedLine = activeLine;
  const isPracticed = practicedLines.includes(focusedLine);
  const completedCount = practicedLines.filter((index) => userLineIndexes.includes(index)).length;
  const progress = Math.round((completedCount / userLineIndexes.length) * 100);

  const markLinePracticed = () => {
    setPracticedLines((current) => current.includes(focusedLine) ? current : [...current, focusedLine]);
    const nextLine = userLineIndexes.find((index) => index !== focusedLine && !practicedLines.includes(index));
    if (nextLine !== undefined) {
      setActiveLine(nextLine);
    } else {
      navigate(`/practice/${story.slug}/feedback`);
    }
  };

  return (
    <div className="dashboard-page learning-page speaking-practice-page">
      <nav className="practice-breadcrumb" aria-label="Breadcrumb"><Link to="/courses">Speaking stories</Link><ChevronRight size={14} aria-hidden="true" /><span>{story.title}</span></nav>
      <header className="practice-page-heading">
        <div><p className="dashboard-eyebrow">YOUR SPEAKING ROOM</p><h1>{story.title}</h1><p>{story.description}</p></div>
        <div className="practice-page-meta"><span>{story.level}</span><span><Clock3 size={14} aria-hidden="true" /> {story.duration}</span></div>
      </header>

      <section className="practice-scene-banner">
        <img src={`/assets/lolaspeak/${story.image}`} alt="" />
        <div className="practice-scene-shade" />
        <div className="practice-scene-label"><span className="practice-scene-dot" /> SCENE 01 <span>·</span> {story.category.toUpperCase()}</div>
        <div className="practice-scene-caption"><span className="practice-scene-caption-icon"><Video size={17} aria-hidden="true" /></span><span><strong>Set the scene</strong><small>Read through the conversation, then try your lines.</small></span></div>
        <span className="practice-preview-label">STORY PREVIEW</span>
      </section>

      <div className="practice-content-grid">
        <section className="practice-script-panel">
          <div className="practice-panel-heading"><div><p className="dashboard-card-kicker">FOLLOW THE CONVERSATION</p><h2>Your speaking lines</h2></div><span className="practice-step-count">01 <span>/</span> 03</span></div>
          <p className="practice-script-hint">Choose a line to focus on. Your turn is highlighted in lime.</p>
          <div className="practice-script-list">
            {story.script.map((line, index) => {
              const isYourLine = line.speaker === "Your turn";
              const isComplete = practicedLines.includes(index);
              return <button type="button" key={`${line.speaker}-${index}`} disabled={!isYourLine} className={`practice-script-line${isYourLine ? " is-yours" : ""}${focusedLine === index ? " is-focused" : ""}`} onClick={() => setActiveLine(index)}>
                <span className="practice-speaker">{isComplete ? <Check size={14} aria-hidden="true" /> : isYourLine ? <Mic2 size={14} aria-hidden="true" /> : <MessageCircleIcon />}{line.speaker}</span>
                <span className="practice-line-text">{line.text}</span>
                {isComplete && <span className="practice-line-complete">PRACTICED</span>}
              </button>;
            })}
          </div>
          <p className="practice-local-note"><Sparkles size={14} aria-hidden="true" /> Progress is shown for this visit only.</p>
        </section>

        <aside className="practice-coach-panel">
          <div className="practice-coach-heading"><span className="practice-coach-avatar"><Sparkles size={19} aria-hidden="true" /></span><span><strong>Your speaking coach</strong><small>A little support for your next line</small></span></div>
          <div className="practice-progress-block"><div><span>Lines practiced</span><strong>{completedCount} of {userLineIndexes.length}</strong></div><div className="practice-progress-track"><span style={{ width: `${progress}%` }} /></div></div>
          <div className="practice-focus-card"><p className="dashboard-card-kicker">YOUR TURN</p><p>{story.script[focusedLine]?.text}</p><span><Mic2 size={14} aria-hidden="true" /> Take your time. Speak clearly.</span></div>
          <div className="practice-coach-tip"><span><Target size={16} aria-hidden="true" /></span><p><strong>Try this:</strong> Let the important words in your sentence stand out. A calm, steady pace sounds confident.</p></div>
          <button type="button" className={`practice-complete-button${isPracticed ? " is-complete" : ""}`} onClick={markLinePracticed}>{isPracticed ? <><CheckCircle2 size={17} aria-hidden="true" /> Line practiced</> : <>I practiced this line <Check size={16} aria-hidden="true" /></>}</button>
          <Link className="practice-back-link" to="/courses">Choose another story <ArrowRight size={14} aria-hidden="true" /></Link>
        </aside>
      </div>
    </div>
  );
}

export function SpeakingFeedbackPage() {
  const { storyId } = useParams();
  const story = courseStories.find((item) => item.slug === storyId);

  if (!story) {
    return <Navigate to="/courses" replace />;
  }

  return (
    <div className="dashboard-page learning-page speaking-feedback-page">
      <nav className="practice-breadcrumb" aria-label="Breadcrumb"><Link to="/courses">Speaking stories</Link><ChevronRight size={14} aria-hidden="true" /><Link to={`/practice/${story.slug}`}>{story.title}</Link><ChevronRight size={14} aria-hidden="true" /><span>Session recap</span></nav>
      <section className="feedback-welcome">
        <span className="feedback-welcome-icon"><Award size={23} aria-hidden="true" /></span>
        <p className="dashboard-eyebrow">SESSION COMPLETE</p>
        <h1>You made it through the conversation.</h1>
        <p>{story.title} · A steady step toward speaking with more confidence.</p>
      </section>

      <div className="feedback-content-grid">
        <section className="feedback-score-panel">
          <div className="feedback-panel-heading"><div><p className="dashboard-card-kicker">SAMPLE COACH FEEDBACK</p><h2>A clear, confident start</h2></div><span className="feedback-sample-badge">EXAMPLE</span></div>
          <div className="feedback-score-summary"><div className="pronunciation-score-circle"><span><strong>86</strong><small>/ 100</small></span></div><div><strong>Nice work practicing aloud</strong><p>This sample shows how speaking feedback could appear after a session. It isn’t a live score.</p></div></div>
          <div className="feedback-score-bars">
            {[{ label: "Pronunciation", score: 86 }, { label: "Pace and rhythm", score: 78 }, { label: "Clear expression", score: 91 }].map(({ label, score }) => <div className="feedback-score-row" key={label}><div><span>{label}</span><strong>{score}%</strong></div><div className="progress-skill-track"><span style={{ width: `${score}%` }} /></div></div>)}
          </div>
        </section>

        <aside className="feedback-tip-panel">
          <div className="practice-coach-heading"><span className="practice-coach-avatar"><Sparkles size={19} aria-hidden="true" /></span><span><strong>Your next speaking tip</strong><small>A simple idea to take with you</small></span></div>
          <div className="feedback-tip-card"><span className="feedback-tip-icon"><Volume2 size={17} aria-hidden="true" /></span><p className="dashboard-card-kicker">TRY THIS NEXT TIME</p><h2>Let the key words shine.</h2><p>Give the most important words a little more emphasis. A relaxed pace helps every sentence feel natural.</p></div>
          <div className="feedback-word-chip"><span>USEFUL PHRASE</span><strong>{story.script.find((line) => line.speaker === "Your turn")?.text}</strong></div>
        </aside>
      </div>

      <section className="feedback-next-step">
        <div><p className="dashboard-card-kicker">KEEP YOUR MOMENTUM</p><h2>One more conversation is waiting.</h2><p>Try another everyday scene whenever you’re ready.</p></div>
        <div><Link className="feedback-secondary-link" to={`/practice/${story.slug}`}>Review this scene</Link><Link className="dashboard-primary" to="/courses">Choose another story <ArrowRight size={16} aria-hidden="true" /></Link></div>
      </section>
      <p className="progress-data-note">Feedback shown here is sample UI. Audio capture and live pronunciation scoring are not connected.</p>
    </div>
  );
}

export function ConversationPage() {
  const [activeScenarioId, setActiveScenarioId] = useState(conversationScenarios[0].id);
  const [reply, setReply] = useState("");
  const [sentReplies, setSentReplies] = useState<Array<{ scenarioId: string; text: string }>>([]);
  const activeScenario = conversationScenarios.find((scenario) => scenario.id === activeScenarioId) ?? conversationScenarios[0];
  const messages = [...activeScenario.messages, ...sentReplies.filter((message) => message.scenarioId === activeScenarioId)];

  const sendReply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = reply.trim();
    if (!text) return;
    setSentReplies((current) => [...current, { scenarioId: activeScenarioId, text }]);
    setReply("");
  };

  return (
    <div className="dashboard-page learning-page conversation-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">AI CONVERSATION PRACTICE</p><h1>Find your words in a real conversation</h1><p className="dashboard-intro">Choose a situation, explore the conversation, and practice replying in your own words.</p></div>
        <span className="practice-preview-badge"><Sparkles size={15} aria-hidden="true" /> INTERACTIVE UI PREVIEW</span>
      </header>

      <div className="conversation-layout">
        <aside className="conversation-scenarios">
          <div className="conversation-section-heading"><p className="dashboard-card-kicker">PICK A SITUATION</p><h2>Conversation starters</h2></div>
          <div className="conversation-scenario-list">
            {conversationScenarios.map((scenario) => (
              <button type="button" key={scenario.id} className={`conversation-scenario${activeScenarioId === scenario.id ? " is-active" : ""}`} aria-pressed={activeScenarioId === scenario.id} onClick={() => setActiveScenarioId(scenario.id)}>
                <img src={`/assets/lolaspeak/${scenario.image}`} alt="" />
                <span><small>{scenario.category}</small><strong>{scenario.title}</strong></span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="conversation-scenario-note"><Target size={16} aria-hidden="true" /><p>Pick a familiar moment to make speaking practice feel easier.</p></div>
        </aside>

        <section className="conversation-room">
          <header className="conversation-room-header">
            <span className="conversation-partner-avatar">{activeScenario.partner.slice(0, 1)}</span>
            <span><strong>{activeScenario.partner}</strong><small>{activeScenario.title} <span>·</span> Sample conversation</small></span>
            <span className="conversation-online-dot" aria-label="Preview available" />
          </header>
          <div className="conversation-transcript" aria-live="polite">
            <div className="conversation-date-divider"><span>CONVERSATION PREVIEW</span></div>
            {messages.map((message, index) => (
              <div className={`conversation-message${"scenarioId" in message || message.speaker === "you" ? " is-yours" : ""}`} key={`${index}-${message.text}`}>
                {"scenarioId" in message || message.speaker === "you" ? null : <span className="conversation-message-avatar">{activeScenario.partner.slice(0, 1)}</span>}
                <div><small>{"scenarioId" in message || message.speaker === "you" ? "You" : activeScenario.partner}</small><p>{message.text}</p></div>
              </div>
            ))}
            <p className="conversation-local-label">Messages are added to this screen only; AI replies aren’t connected in this preview.</p>
          </div>
          <div className="conversation-composer-wrap">
            <div className="conversation-suggestion-row"><span>Try a reply</span><button type="button" onClick={() => setReply(activeScenario.prompt)}>{activeScenario.prompt}</button></div>
            <form className="conversation-composer" onSubmit={sendReply}>
              <input aria-label="Your conversation reply" value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Write what you would say…" />
              <button type="submit" aria-label="Add reply" disabled={!reply.trim()}><Send size={17} aria-hidden="true" /></button>
            </form>
            <p className="conversation-composer-hint"><Mic2 size={13} aria-hidden="true" /> Practice writing your response. Voice mode is not connected yet.</p>
          </div>
        </section>

        <aside className="conversation-coach">
          <div className="conversation-coach-title"><span><Sparkles size={17} aria-hidden="true" /></span><div><h2>Conversation coach</h2><p>Gentle ideas to keep it going</p></div></div>
          <div className="conversation-coach-card"><p className="dashboard-card-kicker">A SIMPLE FORMULA</p><strong>Answer + one detail</strong><p>Reply to the question, then add a small detail to give the other person something to ask about.</p></div>
          <div className="conversation-coach-examples"><p>USEFUL STARTERS</p><span>“I usually…”</span><span>“One thing I enjoy is…”</span><span>“What about you?”</span></div>
          <div className="conversation-preview-note"><CheckCircle2 size={16} aria-hidden="true" /><span>This preview keeps your replies local to the page.</span></div>
        </aside>
      </div>
    </div>
  );
}

export function PronunciationPage() {
  const [activeGroup, setActiveGroup] = useState<"All sounds" | "Vowels" | "Word stress" | "Difficult sounds">("All sounds");
  const [selectedWord, setSelectedWord] = useState(pronunciationWords[0].word);
  const [practicedWords, setPracticedWords] = useState<string[]>([]);
  const visibleWords = pronunciationWords.filter((item) => activeGroup === "All sounds" || item.group === activeGroup);
  const activeWord = pronunciationWords.find((item) => item.word === selectedWord) ?? pronunciationWords[0];
  const isPracticed = practicedWords.includes(activeWord.word);
  const togglePracticedWord = () => {
    setPracticedWords((current) => current.includes(activeWord.word)
      ? current.filter((word) => word !== activeWord.word)
      : [...current, activeWord.word]);
  };

  return (
    <div className="dashboard-page learning-page pronunciation-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">SPEAK WITH MORE CLARITY</p><h1>Make every sound more confidently</h1><p className="dashboard-intro">Explore common English sounds and focus on one small speaking skill at a time.</p></div>
        <span className="practice-preview-badge"><Volume2 size={15} aria-hidden="true" /> PRONUNCIATION UI PREVIEW</span>
      </header>

      <section className="pronunciation-hero">
        <div className="pronunciation-hero-copy"><p className="dashboard-card-kicker"><Sparkles size={14} aria-hidden="true" /> YOUR PRONUNCIATION STUDIO</p><h2>Clear speech grows<br />one sound at a time.</h2><p>Choose a word, focus on a sound, and follow a simple speaking tip.</p><div className="pronunciation-hero-tags"><span><Mic2 size={14} aria-hidden="true" /> Sound focus</span><span><Target size={14} aria-hidden="true" /> Your own pace</span></div></div>
        <div className="pronunciation-sample-score"><span className="pronunciation-score-label">SAMPLE FEEDBACK</span><div className="pronunciation-score-circle"><span><strong>86</strong><small>/ 100</small></span></div><strong>Nice and clear</strong><small>Example result · not a live score</small></div>
        <div className="pronunciation-wave" aria-hidden="true">{Array.from({ length: 34 }, (_, index) => <i key={index} style={{ "--wave-height": `${18 + ((index * 17) % 46)}%` } as CSSProperties} />)}</div>
      </section>

      <section className="pronunciation-feedback-row">
        <article className="pronunciation-feedback-card"><span className="pronunciation-feedback-icon"><CheckCircle2 size={18} aria-hidden="true" /></span><div><p className="dashboard-card-kicker">EXAMPLE FEEDBACK</p><h3>Good rhythm. Keep it natural.</h3><p>Give important words a little more emphasis, and let the smaller words flow.</p></div></article>
        <article className="pronunciation-focus-card"><span className="pronunciation-focus-icon"><Headphones size={18} aria-hidden="true" /></span><div><p className="dashboard-card-kicker">TODAY’S FOCUS</p><h3>Word stress</h3><p>Practice where the strongest beat falls in a word.</p></div><span className="pronunciation-focus-count">03 WORDS</span></article>
      </section>

      <section className="learning-section pronunciation-library">
        <div className="learning-section-heading"><div><p className="dashboard-card-kicker">SOUND LIBRARY</p><h2>Choose a word to explore</h2><p>Each card has a small cue to guide your next practice.</p></div><span className="pronunciation-local-note">Practice status is local to this visit</span></div>
        <div className="learning-filter-row pronunciation-filter-row" aria-label="Filter sound groups">
          {(["All sounds", "Vowels", "Word stress", "Difficult sounds"] as const).map((group) => <button key={group} type="button" className={activeGroup === group ? "is-active" : ""} aria-pressed={activeGroup === group} onClick={() => setActiveGroup(group)}>{group}</button>)}
          <span className="learning-result-count">{visibleWords.length} words</span>
        </div>
        <div className="pronunciation-workspace">
          <div className="pronunciation-word-grid">
            {visibleWords.map((item) => <button type="button" key={item.word} className={`pronunciation-word-card${selectedWord === item.word ? " is-selected" : ""}`} onClick={() => setSelectedWord(item.word)}>
              <span className="pronunciation-word-top"><span>{item.group}</span>{practicedWords.includes(item.word) && <Check size={14} aria-label="Practiced" />}</span>
              <strong>{item.word}</strong><small>{item.phonetic}</small><span className="pronunciation-word-focus">{item.focus}</span>
            </button>)}
          </div>
          <aside className="pronunciation-word-detail">
            <p className="dashboard-card-kicker">YOUR SOUND CUE</p><h3>{activeWord.word}</h3><span className="pronunciation-detail-phonetic">{activeWord.phonetic}</span>
            <div className="pronunciation-tip"><span><Sparkles size={15} aria-hidden="true" /></span><p>{activeWord.tip}</p></div>
            <p className="pronunciation-detail-label">FOCUS ON</p><strong className="pronunciation-detail-focus">{activeWord.focus}</strong>
            <button type="button" className={`pronunciation-practice-button${isPracticed ? " is-practiced" : ""}`} onClick={togglePracticedWord}>
              {isPracticed ? <><CheckCircle2 size={16} aria-hidden="true" /> Practiced</> : <>Mark this word practiced <Check size={16} aria-hidden="true" /></>}
            </button>
            <small className="pronunciation-audio-note">Audio playback and live scoring are not connected in this preview.</small>
          </aside>
        </div>
      </section>
    </div>
  );
}

export function ListeningPage() {
  const [activeCategory, setActiveCategory] = useState<(typeof listeningCategories)[number]>("All topics");
  const [activeLessonId, setActiveLessonId] = useState(listeningLessons[0].slug);
  const [transcriptVisible, setTranscriptVisible] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const lesson = listeningLessons.find((item) => item.slug === activeLessonId) ?? listeningLessons[0];
  const visibleLessons = listeningLessons.filter((item) => activeCategory === "All topics" || item.category === activeCategory);
  const isCorrect = selectedAnswer === lesson.answer;

  const selectLesson = (slug: string) => {
    setActiveLessonId(slug);
    setTranscriptVisible(false);
    setSelectedAnswer(null);
    setChecked(false);
  };

  const selectCategory = (category: (typeof listeningCategories)[number]) => {
    setActiveCategory(category);
    const firstLesson = category === "All topics"
      ? listeningLessons[0]
      : listeningLessons.find((item) => item.category === category);
    if (firstLesson) selectLesson(firstLesson.slug);
  };

  return (
    <div className="dashboard-page learning-page listening-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">LISTEN FOR THE LITTLE DETAILS</p><h1>Train your ear, one story at a time</h1><p className="dashboard-intro">Read a short everyday scene, then check what you understood.</p></div>
        <span className="practice-preview-badge"><Headphones size={15} aria-hidden="true" /> LISTENING UI PREVIEW</span>
      </header>

      <section className="listening-hero">
        <div className="listening-hero-copy">
          <p className="dashboard-card-kicker"><Sparkles size={14} aria-hidden="true" /> A SMALL DAILY PRACTICE</p>
          <h2>Listen for meaning, not just words.</h2>
          <p>Choose a short scene, notice the key details, and check your understanding at your own pace.</p>
        </div>
        <div className="listening-hero-art" aria-hidden="true"><span className="listening-orbit listening-orbit-one" /><span className="listening-orbit listening-orbit-two" /><span className="listening-headphone-mark"><Headphones size={35} /></span><span className="listening-sound-wave"><i /><i /><i /><i /><i /><i /><i /></span></div>
      </section>

      <div className="listening-layout">
        <main className="listening-session">
          <section className="listening-story-card">
            <div className="listening-story-header">
              <div><p className="dashboard-card-kicker">YOUR LISTENING SCENE</p><h2>{lesson.title}</h2><p>{lesson.summary}</p></div>
              <div className="listening-story-meta"><span>{lesson.level}</span><span><Clock3 size={14} aria-hidden="true" /> {lesson.duration}</span></div>
            </div>
            <div className="listening-audio-note"><span><Volume2 size={18} aria-hidden="true" /></span><p><strong>Audio isn’t connected in this preview.</strong><small>You can still read the sample transcript and try the listening question.</small></p></div>
            <div className="listening-transcript">
              <div><div><p className="dashboard-card-kicker">TRANSCRIPT</p><h3>{transcriptVisible ? "Read the story" : "Ready to check the transcript?"}</h3></div><button type="button" className="listening-transcript-toggle" aria-expanded={transcriptVisible} onClick={() => setTranscriptVisible((visible) => !visible)}>{transcriptVisible ? "Hide transcript" : "Show transcript"}<ChevronRight size={15} aria-hidden="true" /></button></div>
              {transcriptVisible && <p className="listening-transcript-text">{lesson.transcript}</p>}
            </div>
          </section>

          <section className="listening-question-card">
            <div className="listening-question-heading"><div><p className="dashboard-card-kicker">CHECK YOUR UNDERSTANDING</p><h2>What did you catch?</h2></div><span>01 QUESTION</span></div>
            <p className="listening-question-prompt">{lesson.question}</p>
            <div className="listening-answer-list" role="group" aria-label="Answer choices">
              {lesson.options.map((option) => <button key={option.id} type="button" className={`listening-answer-option${selectedAnswer === option.id ? " is-selected" : ""}${checked && option.id === lesson.answer ? " is-correct" : ""}`} aria-pressed={selectedAnswer === option.id} onClick={() => { setSelectedAnswer(option.id); setChecked(false); }}>
                <span>{option.id.toUpperCase()}</span><strong>{option.text}</strong>{checked && option.id === lesson.answer && <CheckCircle2 size={17} aria-label="Correct answer" />}
              </button>)}
            </div>
            {checked && <div className={`listening-answer-feedback${isCorrect ? " is-correct" : " is-incorrect"}`} role="status"><strong>{isCorrect ? "You caught it." : "Not quite. Look for the key detail."}</strong><p>{isCorrect ? lesson.explanation : "Re-read the scene and notice the time, place, or reason mentioned."}</p></div>}
            {checked && isCorrect
              ? <button className="dashboard-primary listening-check-button" type="button" onClick={() => selectLesson(listeningLessons[(listeningLessons.findIndex((item) => item.slug === lesson.slug) + 1) % listeningLessons.length].slug)}>Try another story <ArrowRight size={16} aria-hidden="true" /></button>
              : <button className="dashboard-primary listening-check-button" type="button" disabled={!selectedAnswer} onClick={() => setChecked(true)}>Check my answer <ArrowRight size={16} aria-hidden="true" /></button>}
          </section>
          <p className="listening-preview-footnote"><Sparkles size={14} aria-hidden="true" /> Sample stories only · answers and progress aren’t saved.</p>
        </main>

        <aside className="listening-library">
          <section className="listening-library-panel">
            <div className="listening-library-heading"><div><p className="dashboard-card-kicker">PICK A SCENE</p><h2>Listening library</h2></div><span>{visibleLessons.length.toString().padStart(2, "0")}</span></div>
            <div className="learning-filter-row listening-filter-row" aria-label="Filter listening scenes">
              {listeningCategories.map((category) => <button key={category} className={activeCategory === category ? "is-active" : ""} type="button" aria-pressed={activeCategory === category} onClick={() => selectCategory(category)}>{category}</button>)}
            </div>
            <div className="listening-lesson-list">
              {visibleLessons.map((item, index) => <button key={item.slug} type="button" className={`listening-lesson-option${item.slug === lesson.slug ? " is-selected" : ""}`} aria-pressed={item.slug === lesson.slug} onClick={() => selectLesson(item.slug)}>
                <span className="listening-lesson-index">{String(index + 1).padStart(2, "0")}</span><span className="listening-lesson-copy"><strong>{item.title}</strong><small>{item.category} <span>·</span> {item.duration}</small></span><ChevronRight size={16} aria-hidden="true" />
              </button>)}
            </div>
          </section>
          <section className="listening-tip-card"><span><Headphones size={17} aria-hidden="true" /></span><p className="dashboard-card-kicker">A LISTENING TIP</p><strong>Listen for the important words.</strong><p>Names, times, places, and reasons often tell you the main point of a short conversation.</p></section>
        </aside>
      </div>
    </div>
  );
}

export function ProgressPage() {
  const [activePeriod, setActivePeriod] = useState<keyof typeof progressPeriods>("This week");
  const activity = progressPeriods[activePeriod];
  const totalMinutes = activity.reduce((total, item) => total + item.minutes, 0);
  const minutesLabel = totalMinutes >= 60
    ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`
    : `${totalMinutes}m`;

  return (
    <div className="dashboard-page learning-page progress-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">YOUR LEARNING JOURNEY</p><h1>Small steps add up</h1><p className="dashboard-intro">A look at the habits and practice that are building your confidence.</p></div>
        <span className="practice-preview-badge"><TrendingUp size={15} aria-hidden="true" /> PROGRESS UI PREVIEW</span>
      </header>

      <section className="progress-hero">
        <img src="/assets/lolaspeak/ProgressGrow.webp" alt="" />
        <div className="progress-hero-shade" />
        <div className="progress-hero-copy"><p className="dashboard-card-kicker"><Sparkles size={14} aria-hidden="true" /> YOUR MOMENTUM</p><h2>You’re showing up.<br />That’s how confidence grows.</h2><p>Keep your practice small, steady, and connected to real conversations.</p><Link className="dashboard-primary" to="/courses">Find your next story <ArrowRight size={16} aria-hidden="true" /></Link></div>
        <span className="progress-sample-tag">SAMPLE ACTIVITY</span>
      </section>

      <div className="progress-stat-grid">
        <article className="progress-stat-card"><span className="progress-stat-icon is-lime"><Flame size={18} aria-hidden="true" /></span><span className="progress-stat-value">6 days</span><span className="progress-stat-label">Practice streak</span><small>One day at a time</small></article>
        <article className="progress-stat-card"><span className="progress-stat-icon is-teal"><Clock3 size={18} aria-hidden="true" /></span><span className="progress-stat-value">{minutesLabel}</span><span className="progress-stat-label">Practice time</span><small>{activePeriod.toLowerCase()}</small></article>
        <article className="progress-stat-card"><span className="progress-stat-icon is-violet"><BookOpen size={18} aria-hidden="true" /></span><span className="progress-stat-value">18</span><span className="progress-stat-label">Words explored</span><small>Useful phrases collected</small></article>
        <article className="progress-stat-card"><span className="progress-stat-icon is-orange"><CheckCircle2 size={18} aria-hidden="true" /></span><span className="progress-stat-value">4</span><span className="progress-stat-label">Stories practiced</span><small>Real-life scenes</small></article>
      </div>

      <div className="progress-dashboard-grid">
        <section className="progress-panel progress-activity-panel">
          <div className="progress-panel-heading"><div><p className="dashboard-card-kicker">YOUR PRACTICE RHYTHM</p><h2>Make room for English</h2></div><div className="progress-period-switch" aria-label="Activity period">{(Object.keys(progressPeriods) as Array<keyof typeof progressPeriods>).map((period) => <button key={period} type="button" className={activePeriod === period ? "is-active" : ""} aria-pressed={activePeriod === period} onClick={() => setActivePeriod(period)}>{period}</button>)}</div></div>
          <div className="progress-chart" role="img" aria-label={`${activePeriod} practice activity: ${totalMinutes} minutes total`}>
            {activity.map(({ day, minutes }) => <div className="progress-chart-day" key={day}><span className="progress-chart-tooltip">{minutes} min</span><span className="progress-chart-bar" style={{ height: `${Math.max(12, (minutes / 34) * 100)}%` }} /><small>{day}</small></div>)}
          </div>
          <div className="progress-chart-legend"><span><i /> Practice minutes</span><strong>{minutesLabel} total</strong></div>
        </section>

        <section className="progress-panel progress-skills-panel">
          <div className="progress-panel-heading"><div><p className="dashboard-card-kicker">SKILLS IN PRACTICE</p><h2>Growing together</h2></div><span className="progress-panel-icon"><Target size={17} aria-hidden="true" /></span></div>
          <div className="progress-skill-list">
            {[{ skill: "Speaking confidence", value: 72 }, { skill: "Listening", value: 64 }, { skill: "Pronunciation", value: 58 }, { skill: "Vocabulary", value: 81 }].map(({ skill, value }) => <div className="progress-skill-row" key={skill}><div><span>{skill}</span><strong>{value}%</strong></div><div className="progress-skill-track"><span style={{ width: `${value}%` }} /></div></div>)}
          </div>
          <p className="progress-skill-footnote">A sample snapshot to show how skill growth can look.</p>
        </section>
      </div>

      <div className="progress-bottom-grid">
        <section className="progress-panel progress-recent-panel">
          <div className="progress-panel-heading"><div><p className="dashboard-card-kicker">RECENT PRACTICE</p><h2>Little wins to remember</h2></div><Link to="/courses">Explore stories <ArrowRight size={14} aria-hidden="true" /></Link></div>
          <div className="progress-recent-list">
            <div className="progress-recent-item"><span className="progress-recent-image"><img src="/assets/lolaspeak/newCover.webp" alt="" /></span><span><strong>At the coffee shop</strong><small>Speaking story · 8 min</small></span><span className="progress-recent-check"><Check size={14} /></span></div>
            <div className="progress-recent-item"><span className="progress-recent-image"><img src="/assets/lolaspeak/LearnWords.webp" alt="" /></span><span><strong>Useful everyday phrases</strong><small>Vocabulary · 5 words</small></span><span className="progress-recent-check"><Check size={14} /></span></div>
            <div className="progress-recent-item"><span className="progress-recent-image"><img src="/assets/lolaspeak/ImprovePronunciation.webp" alt="" /></span><span><strong>Word stress practice</strong><small>Pronunciation · 6 min</small></span><span className="progress-recent-check"><Check size={14} /></span></div>
          </div>
        </section>
        <section className="progress-panel progress-milestone-panel">
          <div className="progress-panel-heading"><div><p className="dashboard-card-kicker">KEEP GOING</p><h2>Your next milestone</h2></div><span className="progress-panel-icon"><Award size={17} aria-hidden="true" /></span></div>
          <div className="progress-milestone"><span className="progress-milestone-badge"><Award size={21} aria-hidden="true" /></span><div><strong>One week of practice</strong><small>Practice on one more day to reach your sample milestone.</small></div></div>
          <div className="progress-milestone-track"><span /></div>
          <div className="progress-milestone-foot"><span>6 of 7 days</span><span>Almost there</span></div>
        </section>
      </div>
      <p className="progress-data-note">This screen uses sample activity for UI preview. Real learning history is not connected.</p>
    </div>
  );
}

function MessageCircleIcon() {
  return <span className="practice-conversation-mark" aria-hidden="true">···</span>;
}

export function VocabularyPage() {
  const [activeFilter, setActiveFilter] = useState<"All words" | "To review" | "Learned">("All words");
  const [search, setSearch] = useState("");
  const [savedWords, setSavedWords] = useState<string[]>(["Could you recommend…?", "Reservation"]);
  const [learnedWords, setLearnedWords] = useState<string[]>([]);
  const visibleWords = vocabularyWords.filter((item) => {
    const matchesFilter = activeFilter === "All words" || (activeFilter === "To review" ? savedWords.includes(item.word) && !learnedWords.includes(item.word) : learnedWords.includes(item.word));
    const matchesSearch = `${item.word} ${item.meaning} ${item.category}`.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const toggleSaved = (word: string) => setSavedWords((current) => current.includes(word) ? current.filter((item) => item !== word) : [...current, word]);
  const toggleLearned = (word: string) => setLearnedWords((current) => current.includes(word) ? current.filter((item) => item !== word) : [...current, word]);

  return (
    <div className="dashboard-page learning-page">
      <header className="dashboard-header learning-page-header">
        <div>
          <p className="dashboard-eyebrow">YOUR WORD COLLECTION</p>
          <h1>Words for the moments that matter</h1>
          <p className="dashboard-intro">Keep useful phrases close and make them part of your everyday English.</p>
        </div>
        <div className="vocab-header-actions"><div className="vocab-count-card"><span className="vocab-count-icon"><BookOpen size={18} aria-hidden="true" /></span><span><strong>{vocabularyWords.length.toString().padStart(2, "0")}</strong><small>words to explore</small></span></div><Link className="dashboard-header-action" to="/vocabulary/practice">Start a review <ArrowRight size={15} aria-hidden="true" /></Link></div>
      </header>

      <section className="vocab-highlight">
        <div className="vocab-highlight-icon"><Volume2 size={21} aria-hidden="true" /></div>
        <div><p className="dashboard-card-kicker">PHRASE OF THE DAY</p><h2>“That works for me.”</h2><p>Say yes to a plan in a relaxed, natural way.</p></div>
        <span className="vocab-highlight-tag">EVERYDAY ENGLISH</span>
      </section>

      <section className="learning-section vocab-collection">
        <div className="learning-section-heading">
          <div><p className="dashboard-card-kicker">YOUR PERSONAL COLLECTION</p><h2>Practice your words</h2><p>Read, listen, and try each phrase in a sentence.</p></div>
          <label className="learning-search"><Search size={17} aria-hidden="true" /><input aria-label="Search vocabulary" placeholder="Find a word or phrase" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        </div>
        <div className="learning-filter-row vocab-filter-row" aria-label="Filter vocabulary">
          {(["All words", "To review", "Learned"] as const).map((filter) => <button key={filter} className={activeFilter === filter ? "is-active" : ""} type="button" aria-pressed={activeFilter === filter} onClick={() => setActiveFilter(filter)}>{filter}</button>)}
          <span className="learning-result-count">{visibleWords.length} {visibleWords.length === 1 ? "phrase" : "phrases"}</span>
        </div>
        {visibleWords.length > 0 ? <div className="vocabulary-grid">
          {visibleWords.map(({ word, pronunciation, meaning, example, category }) => {
            const isLearned = learnedWords.includes(word);
            const isSaved = savedWords.includes(word);
            return <article className={`vocabulary-card${isLearned ? " is-learned" : ""}`} key={word}>
              <div className="vocabulary-card-top"><span className="vocabulary-category">{category}</span><button type="button" className="vocabulary-save" aria-label={`${isSaved ? "Remove" : "Save"} ${word}`} aria-pressed={isSaved} onClick={() => toggleSaved(word)}>{isSaved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}</button></div>
              <h3>{word}</h3><span className="vocabulary-pronunciation">{pronunciation}</span>
              <p className="vocabulary-meaning">{meaning}</p>
              <p className="vocabulary-example">“{example}”</p>
              <button type="button" className={`vocabulary-learn-button${isLearned ? " is-complete" : ""}`} onClick={() => toggleLearned(word)}>{isLearned ? <><Check size={15} aria-hidden="true" /> Learned</> : <>Mark as learned <ArrowRight size={15} aria-hidden="true" /></>}</button>
            </article>;
          })}
        </div> : <div className="learning-empty">Nothing here yet. Keep exploring your collection.</div>}
      </section>
    </div>
  );
}

export function VocabularyReviewPage() {
  const [cardIndex, setCardIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [knownWords, setKnownWords] = useState<string[]>([]);
  const isComplete = cardIndex >= vocabularyWords.length;
  const currentWord = vocabularyWords[cardIndex];
  const progress = Math.round((cardIndex / vocabularyWords.length) * 100);

  const advanceCard = (known: boolean) => {
    if (known && currentWord && !knownWords.includes(currentWord.word)) {
      setKnownWords((current) => [...current, currentWord.word]);
    }
    setCardIndex((current) => current + 1);
    setShowAnswer(false);
  };

  const restartReview = () => {
    setCardIndex(0);
    setShowAnswer(false);
    setKnownWords([]);
  };

  if (isComplete) {
    return (
      <div className="dashboard-page learning-page vocab-review-page">
        <nav className="practice-breadcrumb" aria-label="Breadcrumb"><Link to="/vocabulary">Vocabulary</Link><ChevronRight size={14} aria-hidden="true" /><span>Review complete</span></nav>
        <section className="vocab-review-complete">
          <span className="vocab-review-complete-icon"><CheckCircle2 size={26} aria-hidden="true" /></span>
          <p className="dashboard-eyebrow">NICE WORK</p><h1>You reviewed every phrase.</h1><p>You marked {knownWords.length} of {vocabularyWords.length} as familiar. Keep going at your own pace.</p>
          <div className="vocab-review-summary"><span><strong>{vocabularyWords.length}</strong><small>phrases reviewed</small></span><span><strong>{knownWords.length}</strong><small>felt familiar</small></span></div>
          <div className="vocab-review-complete-actions"><button type="button" className="dashboard-primary" onClick={restartReview}>Review again <ArrowRight size={16} aria-hidden="true" /></button><Link className="feedback-secondary-link" to="/vocabulary">Back to vocabulary</Link></div>
          <small className="pronunciation-audio-note">Your review results are kept only for this visit.</small>
        </section>
      </div>
    );
  }

  return (
    <div className="dashboard-page learning-page vocab-review-page">
      <nav className="practice-breadcrumb" aria-label="Breadcrumb"><Link to="/vocabulary">Vocabulary</Link><ChevronRight size={14} aria-hidden="true" /><span>Quick review</span></nav>
      <header className="vocab-review-header">
        <div><p className="dashboard-eyebrow">A FEW MINUTES FOR YOURSELF</p><h1>Quick phrase review</h1><p>Think of the meaning first, then flip the card when you’re ready.</p></div>
        <Link className="dashboard-header-action" to="/vocabulary"><ChevronLeft size={15} aria-hidden="true" /> All words</Link>
      </header>

      <div className="vocab-review-progress"><div><span>Card {cardIndex + 1} of {vocabularyWords.length}</span><strong>{Math.round(progress)}% complete</strong></div><div className="vocab-review-progress-track"><span style={{ width: `${progress}%` }} /></div></div>

      <section className={`vocab-flashcard${showAnswer ? " is-revealed" : ""}`} aria-live="polite">
        <div className="vocab-flashcard-top"><span className="vocabulary-category">{currentWord.category}</span><span><Sparkles size={14} aria-hidden="true" /> TAKE YOUR TIME</span></div>
        <div className="vocab-flashcard-question"><p>{showAnswer ? "MEANING" : "WHAT DOES THIS MEAN?"}</p><h2>{currentWord.word}</h2><span className="vocabulary-pronunciation">{currentWord.pronunciation}</span></div>
        {showAnswer ? <div className="vocab-flashcard-answer"><p>{currentWord.meaning}</p><blockquote>“{currentWord.example}”</blockquote></div> : <p className="vocab-flashcard-prompt">Pause for a moment and try to remember how you might use this phrase.</p>}
        {!showAnswer && <button type="button" className="dashboard-primary vocab-reveal-button" onClick={() => setShowAnswer(true)}>Reveal meaning <ChevronRight size={16} aria-hidden="true" /></button>}
      </section>

      <div className="vocab-review-controls">
        <button type="button" className="vocab-review-action is-retry" disabled={!showAnswer} onClick={() => advanceCard(false)}><span>Still learning</span><small>Continue to the next phrase</small></button>
        <button type="button" className="vocab-review-action is-known" disabled={!showAnswer} onClick={() => advanceCard(true)}><span>Got it <Check size={16} aria-hidden="true" /></span><small>This phrase feels familiar</small></button>
      </div>
      <p className="vocab-review-local-note">This practice session is a UI preview. Your progress is not saved.</p>
    </div>
  );
}

export function GrammarPage() {
  const [activeLevel, setActiveLevel] = useState<"All levels" | "Beginner" | "Intermediate" | "Advanced">("All levels");
  const visibleLessons = grammarLessons.filter((lesson) => activeLevel === "All levels" || lesson.level === activeLevel);

  return (
    <div className="dashboard-page learning-page">
      <header className="dashboard-header learning-page-header">
        <div><p className="dashboard-eyebrow">GRAMMAR IN REAL CONVERSATIONS</p><h1>Build it into the way you speak</h1><p className="dashboard-intro">Short, practical lessons to help you say what you mean with confidence.</p></div>
        <div className="grammar-progress-chip"><CheckCircle2 size={17} aria-hidden="true" /><span><strong>1 of 5</strong><small>lessons completed</small></span></div>
      </header>

      <section className="grammar-path-card">
        <div className="grammar-path-copy"><span className="dashboard-card-kicker"><Sparkles size={14} aria-hidden="true" /> YOUR NEXT STEP</span><h2>Ask questions naturally</h2><p>Learn a simple pattern for asking questions that keep a conversation moving.</p><div className="grammar-path-meta"><span><Clock3 size={14} aria-hidden="true" /> 8 minutes</span><span><Star size={14} aria-hidden="true" /> Beginner friendly</span></div><Link className="dashboard-primary" to="/grammar/lesson/asking-questions">Continue lesson <ArrowRight size={17} aria-hidden="true" /></Link></div>
        <div className="grammar-path-art"><div className="grammar-art-orbit grammar-art-orbit-one" /><div className="grammar-art-orbit grammar-art-orbit-two" /><span className="grammar-art-bubble grammar-art-bubble-one">How do you say it?</span><span className="grammar-art-bubble grammar-art-bubble-two">What would you recommend?</span><span className="grammar-art-center"><MessageIcon /></span></div>
      </section>

      <section className="learning-section grammar-lessons-section">
        <div className="learning-section-heading"><div><p className="dashboard-card-kicker">YOUR LEARNING PATH</p><h2>Grammar, one useful step at a time</h2><p>Pick up where you left off or choose a new topic.</p></div><span className="grammar-path-count"><span>01</span> / 05</span></div>
        <div className="learning-filter-row grammar-filter-row" aria-label="Filter grammar lessons">
          {(["All levels", "Beginner", "Intermediate", "Advanced"] as const).map((level) => <button key={level} className={activeLevel === level ? "is-active" : ""} type="button" aria-pressed={activeLevel === level} onClick={() => setActiveLevel(level)}>{level}</button>)}
        </div>
        <div className="grammar-lesson-list">
          {visibleLessons.map((lesson, index) => {
            const isSelected = lesson.slug === "asking-questions";
            return <Link className={`grammar-lesson-row${isSelected ? " is-selected" : ""}`} to={`/grammar/lesson/${lesson.slug}`} key={lesson.title}>
              <span className={`grammar-lesson-number${lesson.progress === 100 ? " is-done" : ""}`}>{lesson.progress === 100 ? <Check size={17} aria-hidden="true" /> : String(index + 1).padStart(2, "0")}</span>
              <span className="grammar-lesson-copy"><strong>{lesson.title}</strong><small>{lesson.description}</small></span>
              <span className="grammar-lesson-level">{lesson.level}</span>
              <span className="grammar-lesson-duration"><Clock3 size={14} aria-hidden="true" /> {lesson.duration}</span>
              <ChevronRight className="grammar-lesson-chevron" size={18} aria-hidden="true" />
              {lesson.progress > 0 && <span className="grammar-lesson-progress" style={{ "--lesson-progress": `${lesson.progress}%` } as CSSProperties} />}
            </Link>;
          })}
        </div>
      </section>
    </div>
  );
}

export function GrammarLessonPage() {
  const { lessonId } = useParams();
  const lesson = grammarLessons.find((item) => item.slug === lessonId);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [completed, setCompleted] = useState(false);

  if (!lesson) {
    return <Navigate to="/grammar" replace />;
  }

  const isCorrect = selectedAnswer === lesson.answer;

  return (
    <div className="dashboard-page learning-page grammar-lesson-page">
      <nav className="practice-breadcrumb" aria-label="Breadcrumb"><Link to="/grammar">Grammar</Link><ChevronRight size={14} aria-hidden="true" /><span>{lesson.title}</span></nav>
      <header className="grammar-lesson-header">
        <div><p className="dashboard-eyebrow">A QUICK GRAMMAR LESSON</p><h1>{lesson.title}</h1><p>{lesson.description}</p></div>
        <div className="practice-page-meta"><span>{lesson.level}</span><span><Clock3 size={14} aria-hidden="true" /> {lesson.duration}</span></div>
      </header>

      <div className="grammar-lesson-layout">
        <main className="grammar-lesson-main">
          <section className="grammar-learning-card" id="lesson-pattern">
            <div className="grammar-learning-card-heading"><span className="grammar-learning-icon"><BookOpen size={18} aria-hidden="true" /></span><div><p className="dashboard-card-kicker">01 · THE PATTERN</p><h2>One useful idea</h2></div></div>
            <p className="grammar-learning-principle">{lesson.principle}</p>
            <div className="grammar-formula"><span>THE SHAPE</span><strong>{lesson.formula}</strong></div>
          </section>

          <section className="grammar-examples-card" id="lesson-examples">
            <div><p className="dashboard-card-kicker">02 · HEAR IT IN CONTEXT</p><h2>Examples you can use</h2></div>
            <div className="grammar-examples-list">{lesson.examples.map((example, index) => <div className="grammar-example-row" key={example}><span>{String(index + 1).padStart(2, "0")}</span><p>{example}</p><Volume2 size={16} aria-label="Example pronunciation preview" /></div>)}</div>
            <small>Text examples only · audio is not connected in this preview.</small>
          </section>

          <section className="grammar-exercise-card" id="lesson-practice">
            {completed ? <div className="grammar-lesson-complete">
              <span><CheckCircle2 size={22} aria-hidden="true" /></span><p className="dashboard-card-kicker">LESSON COMPLETE</p><h2>That pattern is taking shape.</h2><p>You finished this sample exercise. Your lesson progress is not saved.</p><Link className="dashboard-primary" to="/grammar">Back to grammar path <ArrowRight size={16} aria-hidden="true" /></Link>
            </div> : <>
              <div className="grammar-exercise-heading"><div><p className="dashboard-card-kicker">03 · YOUR TURN</p><h2>Try one for yourself</h2></div><span>1 QUESTION</span></div>
              <p className="grammar-exercise-prompt">{lesson.question}</p>
              <div className="grammar-answer-list" role="group" aria-label="Answer choices">
                {lesson.options.map((option) => <button key={option.id} type="button" className={`grammar-answer-option${selectedAnswer === option.id ? " is-selected" : ""}${checked && option.id === lesson.answer ? " is-correct" : ""}`} aria-pressed={selectedAnswer === option.id} onClick={() => { setSelectedAnswer(option.id); setChecked(false); }}>
                  <span>{option.id.toUpperCase()}</span><strong>{option.text}</strong>{checked && option.id === lesson.answer && <CheckCircle2 size={17} aria-label="Correct answer" />}
                </button>)}
              </div>
              {checked && <div className={`grammar-answer-feedback${isCorrect ? " is-correct" : " is-incorrect"}`} role="status"><strong>{isCorrect ? "That’s right." : "Not quite. Give it another try."}</strong><p>{isCorrect ? lesson.explanation : "Look back at the pattern above, then choose the sentence that follows it."}</p></div>}
              {checked && isCorrect
                ? <button className="dashboard-primary grammar-check-button" type="button" onClick={() => setCompleted(true)}>Finish this lesson <Check size={16} aria-hidden="true" /></button>
                : <button className="dashboard-primary grammar-check-button" type="button" disabled={!selectedAnswer} onClick={() => setChecked(true)}>Check my answer <ArrowRight size={16} aria-hidden="true" /></button>}
            </>}
          </section>
        </main>

        <aside className="grammar-lesson-aside">
          <section className="grammar-aside-panel"><p className="dashboard-card-kicker">YOUR MINI LESSON</p><h2>Learn at your pace</h2><div className="grammar-mini-steps"><a href="#lesson-pattern"><span>01</span> Learn the pattern <Check size={13} /></a><a href="#lesson-examples"><span>02</span> Read examples <ChevronRight size={14} /></a><a href="#lesson-practice"><span>03</span> Try one yourself <ChevronRight size={14} /></a></div><p className="grammar-aside-note"><Sparkles size={14} aria-hidden="true" /> Progress stays on this page preview.</p></section>
          <section className="grammar-aside-tip"><span><MessageIcon /></span><p className="dashboard-card-kicker">SPEAKING TIP</p><strong>Use the pattern in a real moment.</strong><p>Think of a conversation you had today. How could this grammar help you say it more clearly?</p></section>
          <Link className="grammar-back-link" to="/grammar"><ChevronLeft size={15} aria-hidden="true" /> All grammar lessons</Link>
        </aside>
      </div>
    </div>
  );
}

function MessageIcon() {
  return <span className="grammar-message-mark" aria-hidden="true">Aa</span>;
}

export function SettingsPage({ name, email }: { name: string; email?: string }) {
  const [reminders, setReminders] = useState(true);
  const [soundEffects, setSoundEffects] = useState(true);
  const [showPronunciation, setShowPronunciation] = useState(true);
  const [weeklyGoal, setWeeklyGoal] = useState("15 minutes");

  return (
    <div className="dashboard-page learning-page">
      <header className="dashboard-header learning-page-header"><div><p className="dashboard-eyebrow">MAKE LOLA SPEAK YOURS</p><h1>Your learning preferences</h1><p className="dashboard-intro">Set up a comfortable space for your English practice.</p></div></header>
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections"><a className="is-active" href="#account-settings"><UserRound size={17} /> Account</a><a href="#practice-settings"><Settings2 size={17} /> Practice preferences</a><a href="#reminder-settings"><Bell size={17} /> Reminders</a><a href="#appearance-settings"><Moon size={17} /> Appearance</a></nav>
        <div className="settings-content">
          <section className="settings-panel" id="account-settings"><div className="settings-panel-heading"><span className="settings-heading-icon"><UserRound size={18} /></span><div><h2>Your account</h2><p>Your learner profile at a glance.</p></div></div><div className="settings-profile"><span className="settings-avatar">{name.slice(0, 1).toUpperCase()}</span><div><strong>{name}</strong><small>{email || "Lola Speak learner"}</small></div><span className="settings-profile-badge">LEARNER</span></div></section>
          <section className="settings-panel" id="practice-settings"><div className="settings-panel-heading"><span className="settings-heading-icon"><Target size={18} /></span><div><h2>Practice preferences</h2><p>Choose a pace that feels right for you.</p></div></div><label className="settings-select-row"><span><strong>Weekly practice goal</strong><small>A small, steady habit adds up.</small></span><select value={weeklyGoal} onChange={(event) => setWeeklyGoal(event.target.value)}><option>5 minutes</option><option>15 minutes</option><option>30 minutes</option><option>1 hour</option></select></label><SettingsToggle title="Show pronunciation guide" description="See a phonetic guide while practicing words." enabled={showPronunciation} onChange={() => setShowPronunciation((value) => !value)} /></section>
          <section className="settings-panel" id="reminder-settings"><div className="settings-panel-heading"><span className="settings-heading-icon"><Bell size={18} /></span><div><h2>Reminders</h2><p>Friendly nudges to help you stay consistent.</p></div></div><SettingsToggle title="Practice reminders" description="Keep a gentle reminder on your learning home." enabled={reminders} onChange={() => setReminders((value) => !value)} /><SettingsToggle title="Practice sounds" description="Play small audio cues while using the app." enabled={soundEffects} onChange={() => setSoundEffects((value) => !value)} /></section>
          <section className="settings-panel" id="appearance-settings"><div className="settings-panel-heading"><span className="settings-heading-icon"><Moon size={18} /></span><div><h2>Appearance</h2><p>A calm, focused look for your study time.</p></div></div><div className="settings-theme-option"><span className="settings-theme-preview"><span /></span><span><strong>Midnight focus</strong><small>Dark theme · Easy on the eyes</small></span><CheckCircle2 size={19} aria-label="Selected theme" /></div></section>
        </div>
      </div>
    </div>
  );
}

function SettingsToggle({ title, description, enabled, onChange }: { title: string; description: string; enabled: boolean; onChange: () => void }) {
  return <div className="settings-toggle-row"><span><strong>{title}</strong><small>{description}</small></span><button className={`settings-toggle${enabled ? " is-enabled" : ""}`} type="button" role="switch" aria-checked={enabled} aria-label={title} onClick={onChange}><span /></button></div>;
}
