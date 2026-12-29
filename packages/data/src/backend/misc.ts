/** Ports FirstLaunchRepository, LevelCheckRepository and LanguageTestRepository, plus watch lessons and tutor content. */
import type { LanguageTestResultRow, LevelCheckResultRow, UserPreferencesRow } from '../generated/entities.ts';
import { query } from '../room.ts';
import type { Segment } from './speak.ts';
import type { Daos } from './util.ts';

export interface WatchLesson { id: number; name: string; cover: string | null; segments: Segment[] }
/** "See an issue?" Android sends these texts to its makers. Here they are kept, for the backup and for a file. */
export interface Report { at: string; where: string; what: string; text: string }
const KEY_REPORTS = 'web:reports';
interface TutorRow { data: string; key: string }

const EMPTY: UserPreferencesRow = {
  id: 1, howYouFindId: null, username: null, ageId: null, englishLevel: null, hows: null, whys: null, struggles: null, topics: null,
  practiceGoal: null, notificationsEnabled: null, notificationTime: null, onboardingFinishedAt: null, updatedAt: 0,
};

export class MiscRepository {
  private readonly d: Daos;
  constructor(d: Daos) { this.d = d; }

  /** A document of the asset_json table (question sets, Lottie animations). */
  getAssetJson(name: string): unknown { return JSON.parse(this.d.assets.get(name) ?? 'null'); }

  getPreferences(): UserPreferencesRow { return this.d.preferences.get() ?? { ...EMPTY }; }
  updatePreferences(change: Partial<UserPreferencesRow>): UserPreferencesRow {
    const row = { ...this.getPreferences(), ...change, id: 1, updatedAt: Date.now() };
    this.d.preferences.save(row);
    return row;
  }

  getReports(): Report[] { return JSON.parse(this.d.appState.get(KEY_REPORTS) ?? '[]') as Report[]; }
  saveReport(r: Omit<Report, 'at'>): void { this.d.appState.put({ key: KEY_REPORTS, value: JSON.stringify([...this.getReports(), { at: new Date().toISOString(), ...r }]) }); }

  saveLevelCheck(row: LevelCheckResultRow): number { return this.d.levelCheck.save(row); }
  getLatestLevelCheck(): LevelCheckResultRow | null { return this.d.levelCheck.latest(); }
  saveLanguageTest(row: LanguageTestResultRow): number { return this.d.languageTest.save(row); }
  getLatestLanguageTest(): LanguageTestResultRow | null { return this.d.languageTest.latest(); }

  /** The text of a watch video. The videos themselves are not in the content pack. */
  getWatchLesson(videoId: number): WatchLesson | null {
    const v = query(this.d.db, 'SELECT * FROM watch_video_info WHERE id = :videoId', { videoId })[0];
    if (!v) return null;
    const rows = query(this.d.db, `SELECT s.* FROM watch_segment_info s JOIN watch_tip_info t ON t.id = s.tipId
      WHERE t.videoId = :videoId ORDER BY t.position, s.startTime`, { videoId });
    const list = (s: unknown): string[] => { try { return JSON.parse(String(s ?? '[]')) as string[]; } catch { return []; } };
    return {
      id: videoId, name: v.name as string, cover: v.coverImage as string | null,
      segments: rows.map((s) => ({
        id: s.id as number, startTime: s.startTime as number, endTime: s.endTime as number, recognition: s.recognition === 1,
        position: s.position as number, text: s.subtitlesSource as string, translation: '', audio: null, hiddenWords: list(s.hiddenWords),
        listenAndSpeak: list(s.listenAndSpeak), aligned: [], transcription: s.pronunciationTranscription as string | null, phraseId: null, wizard: null,
      })),
    };
  }

  /** The tables the tutor engine builds its content from, as TutorContentLoader reads them. */
  getTutorTables(): Record<string, TutorRow[] | number> {
    const t = this.d.tutor;
    const rows = (list: { data: string }[], key?: (x: never) => string): TutorRow[] =>
      list.map((x) => ({ data: x.data, key: key ? key(x as never) : '' }));
    return {
      topics: rows(t.topics()), scenarios: rows(t.scenarios(), (x: { topic: string }) => x.topic),
      questions: rows(t.questions(), (x: { topic: string }) => x.topic), templates: rows(t.templates()), intents: rows(t.intents()),
      entityCategories: rows(t.entityCategories()), entities: rows(t.entities()), vocabulary: rows(t.vocabulary()),
      grammarRules: rows(t.grammarRules()), grammarPatterns: rows(t.grammarPatterns()),
      lexicon: rows(t.lexicon(), (x: { name: string }) => x.name), version: Number.parseInt(t.info('version') ?? '1', 10) || 1,
    };
  }
  /** The engine's sentence vectors (all models share one engine, so there is at most one row that matters). */
  getTutorVectors(): Uint8Array | null {
    return (this.d.db.all('SELECT data FROM tutor_vector_cache ORDER BY updatedAt DESC LIMIT 1')[0]?.data ?? null) as Uint8Array | null;
  }
  saveTutorVectors(modelId: string, data: Uint8Array): void { this.d.tutor.saveVectorCache({ modelId, data, updatedAt: Date.now() }); }
}
