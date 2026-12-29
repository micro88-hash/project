import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { stopPlaying } from '@lolaspeak/speech';
import { pageChanged, useAccount } from './account.ts';
import { backend } from './backend.ts';
import { t } from './i18n.ts';
import { Icon, Loading, Page, Toasts, useLoad } from './ui.tsx';
import { WidgetHost } from './widget.tsx';
import { JourneyPage } from './screens/journey.tsx';

/** After an update of the web site the files of the page that is open are gone: it starts again, once, with the new ones. */
async function afterUpdate<T>(load: () => Promise<T>): Promise<T> {
  try { return await load(); } catch (e) {
    const last = Number(sessionStorage.getItem('lola.reload'));
    if (!navigator.onLine || Date.now() - last < 30_000) throw e;
    sessionStorage.setItem('lola.reload', String(Date.now()));
    location.reload();
    return new Promise<never>(() => {});
  }
}
const from = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) => lazy(async () => ({ default: (await afterUpdate(load))[name] }));
const journey = () => import('./screens/journey-more.tsx'), words = () => import('./screens/words.tsx'), practice = () => import('./screens/words-practice.tsx');
const grammar = () => import('./screens/grammar.tsx'), speak = () => import('./screens/speak.tsx'), courses = () => import('./screens/courses.tsx'), lesson = () => import('./screens/lesson.tsx');
const chats = () => import('./screens/chats.tsx'), tutor = () => import('./screens/tutor.tsx'), profile = () => import('./screens/profile.tsx'), settings = () => import('./screens/settings.tsx'), tests = () => import('./screens/tests.tsx');
const Sections = from(journey, 'SectionsPage'), JourneySettings = from(journey, 'JourneySettingsPage'), UnitCompleted = from(journey, 'UnitCompletedPage');
const Words = from(words, 'WordsPage'), WordsList = from(words, 'WordsListPage'), WordsToLearn = from(words, 'WordsToLearnPage'), Collections = from(() => import('./screens/collections.tsx'), 'CollectionsPage'), WordsPractice = from(practice, 'WordsPracticePage'), GrammarPractice = from(practice, 'GrammarPracticePage');
const Grammar = from(grammar, 'GrammarPage'), Theory = from(grammar, 'TheoryPage'), GrammarSpeaking = from(grammar, 'GrammarSpeakingPage');
const Speak = from(speak, 'SpeakPage'), Packs = from(speak, 'PacksPage'), Courses = from(courses, 'CoursesPage'), Course = from(courses, 'CoursePage'), Topics = from(speak, 'TopicsPage'), ReadingChats = from(speak, 'ReadingChatsPage'), Buddy = from(() => import('./screens/buddy.tsx'), 'BuddyPage');
const Pronunciation = from(() => import('./screens/pronunciation.tsx'), 'PronunciationPage');
const EpisodeInfo = from(courses, 'EpisodeInfoPage'), Episode = from(() => import('./screens/practice.tsx'), 'EpisodePage'), Reward = from(() => import('./screens/reward.tsx'), 'EpisodeRewardPage'), Review = from(() => import('./screens/review.tsx'), 'ReviewPage'), Tips = from(lesson, 'TipsPage'), Watch = from(lesson, 'WatchPage');
const ReadingChat = from(chats, 'ReadingChatPage'), Tutor = from(tutor, 'TutorPage');
const Profile = from(profile, 'ProfilePage'), HallOfFame = from(profile, 'HallOfFamePage'), Awards = from(profile, 'AwardsPage'), Settings = from(settings, 'SettingsPage'), Offline = from(settings, 'OfflinePage'), EnglishLevel = from(settings, 'EnglishLevelPage');
const Account = from(() => import('./screens/account.tsx'), 'AccountPage'), Onboarding = from(() => import('./screens/onboarding.tsx'), 'OnboardingPage'), LanguageTest = from(tests, 'LanguageTestPage'), LevelCheck = from(tests, 'LevelCheckPage');

function Shell() {
  const { news } = useAccount(); // progress of another device came: the page shows it
  const tab = (to: string, icon: string, label: string, className = '') => <NavLink to={to} className={({ isActive }) => `${className}${isActive ? ' active' : ''}`}><Icon name={icon} />{label}</NavLink>;
  return (
    <div className="shell">
      <nav className="tabs">
        {tab('/journey', 'ic_nav_journey', t('screen.journey.header'))}{tab('/speak', 'ic_nav_speak', t('screen.speak.header'))}
        {tab('/words', 'ic_nav_words', t('screen.words.header'))}{tab('/grammar', 'ic_nav_grammar', t('screen.grammar.header'))}
        {tab('/profile', 'ic_profile', t('screen.profile.header'), 'only-wide push')}{tab('/settings', 'ic_setting', t('common.settings'), 'only-wide')}
      </nav>
      <main key={news}><Suspense fallback={<Loading />}><Outlet /></Suspense></main>
    </div>
  );
}
/** Another address is another page, also when only an id changes (the next episode, the next practice): it starts anew. */
function Fresh() { const { pathname, search } = useLocation(); return <Outlet key={pathname + search} />; }
function Changes() {
  const { pathname } = useLocation();
  useEffect(() => { stopPlaying(); scrollTo(0, 0); pageChanged(); }, [pathname]);
  return null;
}
/** A page that fails shows this instead of nothing; the next page starts clean. */
class Guard extends Component<{ path: string; children: ReactNode }, { failed: string | null }> {
  override state = { failed: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { failed: e instanceof Error ? e.message : String(e) }; }
  override componentDidUpdate(before: { path: string }) { if (before.path !== this.props.path && this.state.failed !== null) this.setState({ failed: null }); }
  override render() {
    if (this.state.failed === null) return this.props.children;
    return <Page fill title={t('web.page.failed')}><p className="muted">{this.state.failed}</p>
      <div className="bottom"><button className="btn block" onClick={() => location.reload()}>{t('common.try.again')}</button><button className="btn second block" onClick={() => { location.hash = '#/journey'; }}>{t('screen.journey.header')}</button></div></Page>;
  }
}
const Guarded = ({ children }: { children: ReactNode }) => <Guard path={useLocation().pathname}>{children}</Guard>;
const NotFound = () => <Page back title="404"><p className="muted">{t('web.not_found')}</p></Page>;

/** The first start, until its questions are answered. */
function Start() {
  const { data } = useLoad(() => backend.misc.getPreferences(), []);
  return data ? <Navigate replace to={data.onboardingFinishedAt === null ? '/welcome' : '/journey'} /> : <Loading />;
}

export function App() {
  return (
    <HashRouter>
      <Changes />
      <Guarded><Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/journey" element={<JourneyPage />} /><Route path="/speak" element={<Speak />} />
            <Route path="/words" element={<Words />} /><Route path="/grammar" element={<Grammar />} />
            <Route path="/profile" element={<Profile />} /><Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="/" element={<Start />} />
          <Route element={<Fresh />}>
          <Route path="/journey/sections" element={<Sections />} /><Route path="/journey/settings" element={<JourneySettings />} /><Route path="/journey/unit-completed" element={<UnitCompleted />} />
          <Route path="/pronunciation/pack/:packId" element={<Pronunciation />} /><Route path="/pronunciation/episode/:episodeId" element={<Pronunciation />} />
          <Route path="/words/collections" element={<Collections />} /><Route path="/words/list/:kind/:packId?" element={<WordsList />} /><Route path="/words/learn" element={<WordsToLearn />} /><Route path="/words/practice" element={<WordsPractice />} />
          <Route path="/grammar/theory/:programId/:id" element={<Theory />} /><Route path="/grammar/topic/:programId/:id" element={<GrammarPractice />} /><Route path="/grammar/speaking/:programId/:id" element={<GrammarSpeaking />} />
          <Route path="/packs" element={<Packs />} /><Route path="/courses" element={<Courses />} /><Route path="/course/:id" element={<Course />} />
          <Route path="/topics" element={<Topics />} /><Route path="/chats" element={<ReadingChats />} /><Route path="/buddy" element={<Buddy />} />
          <Route path="/episode/:id" element={<EpisodeInfo />} /><Route path="/episode/:id/practice" element={<Episode />} /><Route path="/episode/:id/reward" element={<Reward />} /><Route path="/episode/:id/review" element={<Review />} />
          <Route path="/episode/:id/tips" element={<Tips />} /><Route path="/watch/:id" element={<Watch />} />
          <Route path="/chat/:id/:difficulty" element={<ReadingChat />} /><Route path="/tutor/:id" element={<Tutor />} />
          <Route path="/account" element={<Account />} /><Route path="/hall-of-fame" element={<HallOfFame />} /><Route path="/awards/:type" element={<Awards />} /><Route path="/offline" element={<Offline />} /><Route path="/english-level" element={<EnglishLevel />} />
          <Route path="/welcome" element={<Onboarding />} /><Route path="/language-test" element={<LanguageTest />} /><Route path="/level-check" element={<LevelCheck />} />
          <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense></Guarded>
      <Toasts /><WidgetHost />
    </HashRouter>
  );
}
