/**
 * The TypeScript port of BackendService and its repositories: everything the screens read and save. It runs inside the
 * DB worker, where SQLite is synchronous, so a method is never interrupted by another one. The UI calls it through
 * createBackend() in ../client.ts, where every method returns a Promise.
 */
import type { Db } from '../room.ts';
import { GrammarRepository } from './grammar.ts';
import { JourneyRepository } from './journey.ts';
import { MiscRepository } from './misc.ts';
import { SpeakRepository } from './speak.ts';
import { SyncRepository } from './sync.ts';
import { AchievementsRepository, AppStateRepository, CHALLENGE_DAYS, StreakRepository, type AchievementItem, type EnglishLevel, type StreakDay } from './state.ts';
import { Daos } from './util.ts';
import { WordsRepository } from './words.ts';

export interface Profile {
  username: string | null; englishLevel: EnglishLevel; week: StreakDay[]; currentStreak: number; maxStreak: number; todayActive: boolean;
  freezes: number; challenge: { progress: number; days: number[] }; minutes: number; wordsLearned: number; phrases: number; speakings: number;
  achievements: AchievementItem[];
}

export class LocalBackend {
  readonly speak: SpeakRepository;
  readonly journey: JourneyRepository;
  readonly words: WordsRepository;
  readonly grammar: GrammarRepository;
  readonly misc: MiscRepository;
  readonly state: AppStateRepository;
  readonly progress: ProgressRepository;
  readonly sync: SyncRepository;

  /** `openState`: the small database of the account, see sync.ts */
  constructor(db: Db, openState: () => Db = () => { throw new Error('No place for the account'); }) {
    const d = new Daos(db);
    const streaks = new StreakRepository(d);
    this.state = new AppStateRepository(d);
    this.speak = new SpeakRepository(d, this.state, streaks);
    this.journey = new JourneyRepository(d, this.state, streaks);
    this.words = new WordsRepository(d, streaks);
    this.grammar = new GrammarRepository(d, streaks);
    this.misc = new MiscRepository(d);
    this.progress = new ProgressRepository(d, this.state, streaks, this.misc);
    this.sync = new SyncRepository(db, openState);
  }
}

export class ProgressRepository {
  private readonly d: Daos;
  private readonly app: AppStateRepository;
  private readonly streaks: StreakRepository;
  private readonly misc: MiscRepository;
  private readonly achievements: AchievementsRepository;
  constructor(d: Daos, app: AppStateRepository, streaks: StreakRepository, misc: MiscRepository) {
    this.d = d; this.app = app; this.streaks = streaks; this.misc = misc;
    this.achievements = new AchievementsRepository(d, streaks);
  }
  getProfile(): Profile {
    const a = this.d.achievements;
    return {
      username: this.misc.getPreferences().username, englishLevel: this.app.englishLevel(), week: this.streaks.lastWeek(),
      currentStreak: this.streaks.currentStreak(), maxStreak: this.streaks.maxStreak(), todayActive: this.streaks.isTodayActivated(),
      freezes: this.streaks.freezes(), challenge: { progress: this.streaks.challengeProgress(), days: CHALLENGE_DAYS },
      minutes: this.achievements.activityMinutes(), wordsLearned: a.countLearnedWords(), phrases: a.countPronouncedPhrases(),
      speakings: a.countCompletedSpeakings(), achievements: this.achievements.list(),
    };
  }
  takeNewAchievements(): AchievementItem[] { return this.achievements.takeNew(); }
  /** For the pages after a unit: the new awards, and the next level of every award. */
  takeAwards(): { completed: AchievementItem[]; inProgress: AchievementItem[] } {
    return { completed: this.achievements.takeNew(), inProgress: this.achievements.list().filter((a) => a.state === 'STARTED') };
  }
  addActivityTime(seconds: number): void { this.achievements.addActivityTime(seconds); }
  getStreak(): { current: number; week: StreakDay[]; today: boolean } {
    return { current: this.streaks.currentStreak(), week: this.streaks.lastWeek(), today: this.streaks.isTodayActivated() };
  }
}
