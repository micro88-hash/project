/** Ports StreakRepository, AppStateRepository (local part) and AchievementsRepository. */
import type { AchievementLevelInfo, AchievementProgressInfo } from '../generated/entities.ts';
import { transaction } from '../room.ts';
import { localDay, type Daos } from './util.ts';

export type EnglishLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
export const ENGLISH_LEVELS: EnglishLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];
export const CHALLENGE_DAYS = [0, 3, 7, 14, 30];

export interface StreakDay { date: string; state: 'ACTIVE' | 'MISSED' | 'FUTURE' }

/** The table has paths of app assets without the prefix that the other media columns have. */
const asset = (path: string | null) => (path && !path.includes(':') ? `file:///android_asset/${path}` : path);
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export class StreakRepository {
  private readonly d: Daos;
  constructor(d: Daos) { this.d = d; }

  private days(): Set<string> {
    try { return new Set(JSON.parse(this.d.appState.get('streak_days') ?? '[]') as string[]); } catch { return new Set(); }
  }
  /** True when today was not a streak day before. */
  markToday(): boolean {
    const days = this.days();
    const today = localDay();
    if (days.has(today)) return false;
    this.d.appState.put({ key: 'streak_days', value: JSON.stringify([...days, today].sort()) });
    return true;
  }
  isTodayActivated(): boolean { return this.days().has(localDay()); }
  currentStreak(): number {
    const days = this.days();
    let day = new Date();
    if (!days.has(localDay(day))) day = addDays(day, -1); // today is still open
    let count = 0;
    while (days.has(localDay(day))) { count++; day = addDays(day, -1); }
    return count;
  }
  maxStreak(): number {
    let best = 0; let run = 0; let previous = '';
    for (const day of [...this.days()].sort()) {
      const [y, m, d] = day.split('-').map(Number) as [number, number, number];
      run = previous && localDay(addDays(new Date(y, m - 1, d), -1)) === previous ? run + 1 : 1;
      best = Math.max(best, run);
      previous = day;
    }
    return best;
  }
  /** Monday to Sunday of this week. */
  lastWeek(): StreakDay[] {
    const days = this.days();
    const now = new Date();
    const today = localDay(now);
    const monday = addDays(now, -((now.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => {
      const date = localDay(addDays(monday, i));
      return { date, state: days.has(date) ? 'ACTIVE' : date < today ? 'MISSED' : 'FUTURE' };
    });
  }
  freezes(): number { return Number.parseInt(this.d.appState.get('streak_freezes') ?? '0', 10) || 0; }
  challengeProgress(): number { return Math.min(this.currentStreak(), CHALLENGE_DAYS.at(-1)!); }
}

export class AppStateRepository {
  private readonly d: Daos;
  constructor(d: Daos) { this.d = d; }

  get(key: string): string | null { return this.d.appState.get(key); }
  put(key: string, value: string): void { this.d.appState.put({ key, value }); }
  json<T>(key: string, fallback: T): T {
    try { return JSON.parse(this.d.appState.get(key) ?? 'null') ?? fallback; } catch { return fallback; }
  }
  englishLevel(): EnglishLevel {
    const v = this.d.appState.get('english_level')?.trim().toUpperCase() as EnglishLevel;
    return ENGLISH_LEVELS.includes(v) ? v : 'INTERMEDIATE';
  }
  saveUsersLevel(level: EnglishLevel): void { this.put('english_level', level); }
}

export const ACHIEVEMENT_TYPES = ['PRONUNCIATION_GURU', 'LORD_OF_TIME', 'SPEAKING_MASTER', 'STREAKS_POWER', 'UNSPEAKABLE'] as const;
export type AchievementType = typeof ACHIEVEMENT_TYPES[number];
export interface AchievementItem {
  type: AchievementType; level: number; amount: number; progress: number; image: string | null;
  state: 'COMPLETED' | 'STARTED' | 'LOCKED';
}

export class AchievementsRepository {
  private readonly d: Daos;
  private readonly streaks: StreakRepository;
  constructor(d: Daos, streaks: StreakRepository) { this.d = d; this.streaks = streaks; }

  private levels(type: string): AchievementLevelInfo[] {
    return this.d.achievements.getLevels().filter((l) => l.type === type).sort((a, b) => a.level - b.level);
  }
  private progress(type: AchievementType): number {
    const a = this.d.achievements;
    switch (type) {
      case 'UNSPEAKABLE': return a.countLearnedWords();
      case 'PRONUNCIATION_GURU': return a.countPronouncedPhrases();
      case 'SPEAKING_MASTER': return a.countCompletedSpeakings();
      case 'LORD_OF_TIME': return this.activityMinutes();
      case 'STREAKS_POWER': return this.streaks.currentStreak();
    }
  }
  activityMinutes(): number { return Math.floor(this.d.activity.totalSeconds() / 60); }

  addActivityTime(seconds: number): void {
    if (seconds <= 0) return;
    const now = Date.now();
    transaction(this.d.db, () => {
      this.d.activity.ensureDay(localDay(), now);
      this.d.activity.addToDay(localDay(), Math.round(seconds), now);
    });
  }
  list(): AchievementItem[] {
    return ACHIEVEMENT_TYPES.flatMap((type) => {
      const progress = this.progress(type);
      const levels = this.levels(type);
      const open = levels.findIndex((l) => progress < l.amount);
      return levels.map((l, i): AchievementItem => ({
        type, level: l.level, amount: l.amount, progress: Math.min(progress, l.amount), image: asset(l.image),
        state: progress >= l.amount ? 'COMPLETED' : i === open ? 'STARTED' : 'LOCKED',
      }));
    });
  }
  /** Levels reached since the last call. Each level is reported once. */
  takeNew(): AchievementItem[] {
    const fresh: AchievementItem[] = [];
    for (const type of ACHIEVEMENT_TYPES) {
      const state: AchievementProgressInfo = this.d.achievements.getProgress(type) ?? { type, progress: 0, notifiedLevel: 0 };
      const progress = this.progress(type);
      const reached = this.levels(type).filter((l) => progress >= l.amount);
      fresh.push(...reached.filter((l) => l.level > state.notifiedLevel).map((l): AchievementItem => (
        { type, level: l.level, amount: l.amount, progress, image: asset(l.image), state: 'COMPLETED' })));
      const highest = reached.at(-1)?.level ?? 0;
      if (highest > state.notifiedLevel) this.d.achievements.saveProgress({ ...state, notifiedLevel: highest });
    }
    return fresh;
  }
}
