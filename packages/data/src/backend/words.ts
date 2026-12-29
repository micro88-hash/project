/**
 * Ports WordsRepository. One deliberate difference: almost every row of the shipped word_item_data has an empty
 * translation, and the Android queries skip such words. Here the meaning of a word is its translation or, when that
 * is empty, its English description. The rows themselves are not changed.
 */
import type { SentenceItemData } from '../generated/entities.ts';
import { query, transaction, type Row } from '../room.ts';
import type { StreakRepository } from './state.ts';
import type { Daos } from './util.ts';

export const SUCCESS_TRAIN_COUNT = 8;
const DEFAULT_DAILY_WORDS_COUNT = 5;
const WORDS_TO_LEARN_BATCH = 10;
const REVIEW_WORDS_COUNT = 2;
const MAX_PUZZLE_WORDS = 12;
const KEY_DAILY = 'setting:words-daily-count';
const journeyWordsKey = (itemId: number) => `journey-words:${itemId}`;

export interface Word {
  id: number; word: string; meaning: string; description: string; transcription: string; audio: string | null; cefrLevel: string | null;
}
export interface WordRow extends Word { trainTotal: number; mistakeTotal: number; completed: boolean; started: boolean; updatedAt: number }
export interface PackProgress { total: number; completed: number; inProgress: number }
export interface WordsPack { id: number; title: string; cover: string | null; englishLevel: string | null; progress: PackProgress }
export interface WordsCategory { id: number; title: string; packs: WordsPack[] }
export interface UserPack { id: number; title: string; emoji: string | null; progress: PackProgress }
export interface WordsLevel { id: number; title: string; lower: number; upper: number | null; englishLevel: string | null; isCurrent: boolean }
export interface WordsHome {
  completed: number; inProgress: number; todayCompleted: number; todayInProgress: number; dailyGoal: number;
  favorites: PackProgress; levels: WordsLevel[]; categories: WordsCategory[]; userPacks: UserPack[];
}
export type WordsKind = 'PACKS' | 'USER_PACKS' | 'FAVORITES' | 'COMPLETED' | 'IN_PROGRESS';
export type WordsSort = 'default' | 'az' | 'za' | 'oldest';
export interface WordsList { title: string; emoji: string | null; words: WordRow[] }

export type ExerciseType = 'TRANSLATE_SINGLE_CHOICE' | 'LISTEN_SINGLE_CHOICE' | 'FILL_IN_BLANKS' | 'TRANSLATE_PAIRS'
  | 'TRANSLATE_PUZZLE' | 'LISTEN_PUZZLE' | 'READ_SPEAK';
export interface ExerciseOption { id: number; word: string; meaning: string | null }
export interface Exercise {
  id: number; type: ExerciseType; wordId: number; word: string | null; meaning: string | null; audio: string | null;
  options: ExerciseOption[]; sentence: string | null; sentence2: string | null;
}
/** `before`: the learned words and those in progress when the practice starts, for "+3" on its last page. */
export interface Practice { items: Exercise[]; repeat: Exercise[]; before: { learned: number; inProgress: number } }
export interface PracticeStats { completed: WordRow[]; inProgress: WordRow[]; percent: number; inProgressTotal: number; learnedTotal: number }
export interface SentenceWord { word: string; entry: Word | null; base: string | null }

const MEANING = "COALESCE(NULLIF(TRIM(w.translation), ''), NULLIF(TRIM(w.description), ''))";
const WORD = `w.id, w.word, ${MEANING} AS meaning, w.description, w.transcription, w.audio, w.cefrLevel`;
const toWord = (r: Row): Word => ({
  id: r.id as number, word: r.word as string, meaning: (r.meaning as string | null) ?? '', description: (r.description as string | null) ?? '',
  transcription: (r.transcription as string | null) ?? '', audio: (r.audio as string | null) || null, cefrLevel: /^[ABC][12]$/.test(String(r.cefrLevel)) ? r.cefrLevel as string : null, // some words hold codes of the old server
});

export function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}
const pick = <T>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
/** Kotlin's String.noPunctuation: no ASCII punctuation except the apostrophe. */
export const noPunctuation = (s: string) => s.replace(/[!-&(-/:-@[-`{-~]/g, '');
const startOfToday = () => new Date().setHours(0, 0, 0, 0);

export class WordsRepository {
  private readonly d: Daos;
  private readonly streaks: StreakRepository;
  constructor(d: Daos, streaks: StreakRepository) { this.d = d; this.streaks = streaks; }

  private rows(sql: string, args: Record<string, unknown> = {}): Row[] { return query(this.d.db, sql, args); }
  private setting<T>(key: string, fallback: T): T {
    try { return JSON.parse(this.d.words.getOfflineResponse(key)?.payload ?? 'null') ?? fallback; } catch { return fallback; }
  }
  private putSetting(key: string, value: unknown): void {
    this.d.words.saveOfflineResponse({ cacheKey: key, payload: JSON.stringify(value) });
  }

  // ---- Main screen -------------------------------------------------------------------------------------------

  getDailyWordsCount(): number { return this.setting(KEY_DAILY, DEFAULT_DAILY_WORDS_COUNT); }
  saveDailyWordsCount(count: number): void { this.putSetting(KEY_DAILY, Math.max(1, count)); }

  getWordsData(): WordsHome {
    const w = this.d.words;
    const since = startOfToday();
    const completed = w.countCompletedWords();
    const offsets = w.getOffsets();
    // the level whose range holds the number of learned words, as in the daily word widget
    const current = offsets.findIndex((o) => completed < (o.upperOffset ?? Infinity));
    const progress = new Map(w.getBuiltInPackProgress().map((p) => [p.packId, p]));
    const packs = w.getBuiltInPacks();
    return {
      completed, inProgress: w.countInProgressWords(),
      todayCompleted: w.countCompletedWordsSince(since), todayInProgress: w.countInProgressWordsSince(since),
      dailyGoal: this.getDailyWordsCount(), favorites: this.progressOf(w.getFavoriteWordIds()),
      levels: offsets.map((o, i) => ({
        id: o.id, title: o.title, lower: o.lowerOffset, upper: o.upperOffset, englishLevel: o.englishLevel, isCurrent: i === current })),
      categories: w.getCategories().map((c) => ({
        id: c.id, title: c.title,
        packs: packs.filter((p) => p.wordsCategoryInfoId === c.id).map((p) => {
          const x = progress.get(p.id);
          return {
            id: p.id, title: p.title, cover: p.cover, englishLevel: p.englishLevel,
            progress: { total: x?.total ?? p.wordsCount, completed: x?.completed ?? 0, inProgress: x?.inProgress ?? 0 },
          };
        }),
      })),
      userPacks: this.getUserPacks(),
    };
  }
  getUserPacks(): UserPack[] {
    return this.d.words.getUserPacks().map((p) => (
      { id: p.id, title: p.title, emoji: p.emoji, progress: this.progressOf(this.d.words.getUserPackWordIds(p.id)) }));
  }
  private progressOf(ids: number[]): PackProgress {
    const unique = [...new Set(ids)];
    const rows = unique.length ? this.d.words.getWordProgressList(unique) : [];
    const completed = rows.filter((r) => r.completed).length;
    return { total: unique.length, completed, inProgress: rows.length - completed };
  }

  // ---- Lists -------------------------------------------------------------------------------------------------

  private withProgress(ids: number[]): WordRow[] {
    if (!ids.length) return [];
    const byId = new Map(this.rows(`SELECT ${WORD}, p.wordId AS started, COALESCE(p.trainTotal, 0) AS trainTotal,
      COALESCE(p.mistakeTotal, 0) AS mistakeTotal, COALESCE(p.completed, 0) AS completed, COALESCE(p.updatedAt, 0) AS updatedAt
      FROM word_item_data w LEFT JOIN word_progress_info p ON p.wordId = w.id WHERE w.id IN (:ids)`, { ids }).map((r): [number, WordRow] => [
      r.id as number, {
        ...toWord(r), trainTotal: r.trainTotal as number, mistakeTotal: r.mistakeTotal as number, completed: r.completed !== 0,
        started: r.started !== null, updatedAt: r.updatedAt as number,
      }]));
    return [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
  }
  getWords(kind: WordsKind, packId: number | null, sort: WordsSort = 'default'): WordsList {
    const w = this.d.words;
    let ids: number[]; let title = ''; let emoji: string | null = null;
    switch (kind) {
      case 'PACKS': ids = w.getBuiltInPackWordIds(packId!); title = w.getBuiltInPack(packId!)?.title ?? ''; break;
      case 'USER_PACKS': {
        ids = w.getUserPackWordIds(packId!);
        const pack = w.getUserPack(packId!);
        title = pack?.title ?? ''; emoji = pack?.emoji ?? null; break;
      }
      case 'FAVORITES': ids = w.getFavoriteWordIds(); break;
      default: ids = w.getWordsWithProgress(kind === 'COMPLETED').map((r) => r.id);
    }
    const words = this.withProgress(ids);
    const byText = (a: WordRow, b: WordRow) => a.word.toLowerCase().localeCompare(b.word.toLowerCase()) || a.id - b.id;
    if (sort === 'az') words.sort(byText);
    else if (sort === 'za') words.sort((a, b) => byText(b, a));
    else if (sort === 'oldest') words.reverse();
    return { title, emoji, words };
  }
  getWord(id: number): { word: Word; sentences: { text: string; translation: string }[]; favorite: boolean; packs: number[] } | null {
    const row = this.rows(`SELECT ${WORD} FROM word_item_data w WHERE w.id = :id`, { id })[0];
    if (!row) return null;
    const sentences = this.d.words.getSentencesForWord(id).flatMap((s) => (s.sentence2?.trim() ? [{ text: s.sentence2.trim(), translation: s.translation ?? '' }] : []));
    return {
      word: toWord(row), favorite: this.d.words.getFavoriteWordIds().includes(id),
      sentences: [...new Map(sentences.reverse().map((s) => [s.text.toLowerCase(), s])).values()].reverse(), // the library has some of them twice
      packs: this.d.words.getUserPacks().filter((p) => this.d.words.countUserPackWord(p.id, id) > 0).map((p) => p.id),
    };
  }
  searchWords(text: string, limit = 30): Word[] {
    const t = text.trim().toLowerCase().replace(/[\\%_]/g, '\\$&');
    if (!t) return [];
    return this.rows(`SELECT ${WORD} FROM word_item_data w WHERE w.word LIKE :a ESCAPE '\\' ORDER BY LENGTH(w.word), w.word LIMIT :limit`,
      { a: `${t}%`, limit }).map(toWord);
  }

  // ---- Collections and favorites -----------------------------------------------------------------------------

  createWordsUserPack(title: string, emoji: string): number {
    const id = this.d.words.getNextLocalUserPackId();
    this.d.words.saveWordsUserPackInfoInfo({ id, packId: 0, title, emoji });
    return id;
  }
  updateWordsUserPack(packId: number, title: string, emoji: string): void { this.d.words.updateUserPack(packId, title, emoji); }
  deleteCollection(packId: number): void {
    transaction(this.d.db, () => {
      this.d.words.deleteWordsUserPackInfo(packId);
      this.d.words.deleteUserPackWords(packId);
      this.d.words.deleteWordsUserPackProgress(packId);
    });
  }
  addWordToCollection(packId: number, wordId: number): void {
    if (this.d.words.countUserPackWord(packId, wordId) === 0) this.d.words.saveWordsPackItemMap({ id: 0, wordId, packId });
  }
  deleteWordFromCollection(packId: number, wordId: number): void { this.d.words.deleteWordFromCollection(packId, wordId); }
  /** The words of the favorites (null) or of a collection. */
  getCollectionWordIds(packId: number | null): number[] { return packId === null ? this.d.words.getFavoriteWordIds() : this.d.words.getUserPackWordIds(packId); }
  setFavorite(wordId: number, on: boolean): void {
    if (on) this.d.words.saveFavorite({ wordId, createdAt: Date.now() }); else this.d.words.deleteFavorite(wordId);
  }

  // ---- Words to learn ----------------------------------------------------------------------------------------

  /** `first`: the word of the widget, which comes first when the practice is opened from there. */
  getWordsToLearn(count = WORDS_TO_LEARN_BATCH, first?: number): Word[] {
    const word = first ? this.getWord(first)?.word : undefined;
    const list = this.rows(`SELECT ${WORD} FROM word_item_data w LEFT JOIN (
        SELECT i.wordId AS wordId, MIN(p.englishLevel) AS lvl, MIN(p.position) AS pos FROM words_built_in_pack_item_info i
        JOIN words_build_in_pack_info_info p ON p.id = i.packId GROUP BY i.wordId) l ON l.wordId = w.id
      WHERE ${MEANING} IS NOT NULL AND w.id IN (SELECT wordPackId FROM sentence_item_data)
        AND w.id NOT IN (SELECT wordId FROM word_progress_info) AND w.id NOT IN (SELECT wordId FROM words_selected_word_info)
      ORDER BY (l.lvl IS NULL), l.lvl, l.pos, w.id LIMIT :count`, { count }).map(toWord);
    return word ? [word, ...list.filter((w) => w.id !== word.id)].slice(0, count) : list;
  }
  /**
   * The word of the daily words widget: one of the user's vocabulary level (words_offset_info) that is not learned and
   * was not skipped. It changes at midnight. Without such a word the next levels are tried, then the words to learn.
   */
  getWidgetWord(): Word | null {
    const learned = this.d.words.countCompletedWords(), offsets = this.d.words.getOffsets();
    const current = offsets.findIndex((o) => learned < (o.upperOffset ?? Infinity));
    const now = new Date(), day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
    for (const o of offsets.slice(current < 0 ? -1 : current)) {
      const words = this.rows(`SELECT ${WORD} FROM word_item_data w WHERE w.word IN (:words) AND ${MEANING} IS NOT NULL
        AND w.id NOT IN (SELECT wordId FROM word_progress_info WHERE completed = 1) AND w.id NOT IN (SELECT wordId FROM words_selected_word_info WHERE skipped = 1)
        ORDER BY w.id`, { words: o.words.filter((x) => x.trim()) });
      if (words.length) return toWord(words[day % words.length]!);
    }
    return this.getWordsToLearn(1)[0] ?? null;
  }
  saveSelectedWords(words: { id: number; skipped: boolean }[]): void {
    transaction(this.d.db, () => words.forEach((x) => this.d.words.saveSelectedWord({ wordId: x.id, skipped: x.skipped, consumed: true })));
  }
  /** The words chosen for a journey item, used by its practice. */
  startJourneyWords(itemId: number, wordIds: number[]): void {
    this.putSetting(journeyWordsKey(itemId), wordIds);
    this.streaks.markToday();
  }

  // ---- Practice ----------------------------------------------------------------------------------------------

  startWordsPractice(p: { kind?: WordsKind; packId?: number | null; words?: number[] }): Practice {
    const w = this.d.words;
    const daily = this.getDailyWordsCount();
    if (p.words?.length) return this.buildPractice(p.words, []);
    switch (p.kind) {
      case 'PACKS': {
        const ids = w.getBuiltInPackWordIds(p.packId!);
        const done = new Set(w.getWordProgressList(ids).filter((x) => x.completed).map((x) => x.wordId));
        const open = ids.filter((id) => !done.has(id)).slice(0, daily);
        return this.buildPractice(open.length ? open : ids.slice(0, daily), []);
      }
      case 'USER_PACKS': return this.buildPractice(w.getUserPackWordIds(p.packId!).slice(0, daily), []);
      case 'FAVORITES': return this.buildPractice(w.getFavoriteWordIds().slice(0, daily), []);
      case 'COMPLETED': return this.buildPractice(w.getCompletedWordIdsForPractice(daily), []);
      default: return this.buildPractice(w.getInProgressWordIdsForPractice(daily), w.getCompletedWordIdsForPractice(REVIEW_WORDS_COUNT));
    }
  }
  getJourneyWordsPracticeData(itemId: number, type: string): Practice {
    const w = this.d.words;
    const daily = this.getDailyWordsCount();
    let ids: number[];
    if (type === 'WORDS_IN_PROGRESS') {
      ids = w.getInProgressWordIdsForPractice(daily);
      if (!ids.length) ids = w.getCompletedWordIdsForPractice(daily);
    } else {
      ids = this.setting<number[]>(journeyWordsKey(itemId), []);
      if (!ids.length) ids = this.getWordsToLearn(daily).map((x) => x.id);
    }
    return this.buildPractice(ids, []);
  }
  saveWordsPracticeResult(r: { wordId: number; trainTotal: number; mistakeTotal: number }): void {
    const w = this.d.words;
    if (!w.getWord(r.wordId)) return;
    const now = Date.now();
    const before = w.getWordProgress(r.wordId);
    const trainTotal = (before?.trainTotal ?? 0) + r.trainTotal;
    const mistakeTotal = (before?.mistakeTotal ?? 0) + r.mistakeTotal;
    w.saveWordProgress({
      wordId: r.wordId, trainTotal, mistakeTotal,
      completed: before?.completed === true || trainTotal - mistakeTotal >= SUCCESS_TRAIN_COUNT,
      createdAt: before?.createdAt || now, updatedAt: before?.completed ? before.updatedAt : now,
    });
    this.streaks.markToday();
  }
  getPracticeStatistics(wordIds: number[]): PracticeStats {
    const rows = this.withProgress(wordIds);
    const completed = rows.filter((r) => r.completed);
    return {
      completed, inProgress: rows.filter((r) => !r.completed), percent: rows.length ? Math.round((completed.length * 100) / rows.length) : 0,
      inProgressTotal: this.d.words.countInProgressWords(), learnedTotal: this.d.words.countCompletedWords(),
    };
  }

  private buildPractice(mainIds: number[], reviewIds: number[]): Practice {
    return {
      items: this.exercises(this.ordered(mainIds), true),
      repeat: this.exercises(this.ordered(reviewIds.filter((id) => !mainIds.includes(id))), false),
      before: { learned: this.d.words.countCompletedWords(), inProgress: this.d.words.countInProgressWords() },
    };
  }
  private ordered(ids: number[]): Word[] { return this.withProgress(ids).filter((w) => w.meaning !== ''); }

  private exercises(words: Word[], full: boolean): Exercise[] {
    if (!words.length) return [];
    const option = (w: Word): ExerciseOption => ({ id: w.id, word: w.word, meaning: w.meaning });
    const choice: Omit<Exercise, 'id'>[] = []; const blanks: typeof choice = []; const puzzles: typeof choice = []; const speaks: typeof choice = [];
    const pairs: typeof choice = [];
    words.forEach((word, index) => {
      const distractors = this.rows(`SELECT ${WORD} FROM word_item_data w WHERE w.id <> :id AND ${MEANING} IS NOT NULL
        AND ${MEANING} <> :meaning AND w.word <> :word ORDER BY RANDOM() LIMIT 3`, { id: word.id, meaning: word.meaning, word: word.word }).map(toWord);
      const base = { wordId: word.id, word: word.word, meaning: word.meaning, audio: word.audio };
      choice.push({
        ...base, type: word.audio && index % 2 === 1 ? 'LISTEN_SINGLE_CHOICE' : 'TRANSLATE_SINGLE_CHOICE',
        options: shuffled([...distractors, word].map(option)), sentence: null, sentence2: null,
      });
      if (!full) return;
      const sentences = this.d.words.getSentencesForWord(word.id).filter((s) => s.sentence2?.trim());
      const blank = pick(sentences.filter((s) => s.sentence?.includes('***')));
      if (blank) {
        blanks.push({
          ...base, type: 'FILL_IN_BLANKS', meaning: blank.translation || null, audio: blank.audio, sentence: blank.sentence, sentence2: blank.sentence2,
          options: shuffled([...distractors.map(option), { id: word.id, word: blankAnswer(blank, word.word), meaning: word.meaning }]),
        });
      }
      const other = pick(sentences.filter((s) => s !== blank)) ?? blank;
      if (!other) return;
      const text = other.sentence2!.trim();
      const tokens = noPunctuation(text).split(' ');
      const sentence = { ...base, meaning: other.translation || null, audio: other.audio, sentence: text, sentence2: text };
      if (tokens.length >= 2 && tokens.length <= MAX_PUZZLE_WORDS && tokens.every(Boolean)) {
        puzzles.push({
          // a translate puzzle needs a translated sentence; without one the learner hears the sentence
          ...sentence, type: (other.audio && index % 2 === 0) || !other.translation ? 'LISTEN_PUZZLE' : 'TRANSLATE_PUZZLE',
          options: shuffled(tokens.map((t, i) => ({ id: i + 1, word: t, meaning: null }))),
        });
      }
      speaks.push({ ...sentence, type: 'READ_SPEAK', options: [] });
    });
    if (full && words.length >= 3) {
      pairs.push({
        type: 'TRANSLATE_PAIRS', wordId: words[0]!.id, word: null, meaning: null, audio: null, sentence: null, sentence2: null,
        options: words.slice(0, 5).map(option),
      });
    }
    return [...choice, ...blanks, ...pairs, ...puzzles, ...speaks].map((x, i) => ({ ...x, id: i + 1 }));
  }

  // ---- Sentence -> words -------------------------------------------------------------------------------------

  /** One item per word of the sentence. A form that is not in the vocabulary (plural, past, 's ...) gets its base word. */
  sentenceToWords(sentence: string): SentenceWord[] {
    return sentence.trim().replace(/[.,:;?!]/g, '').split(' ').filter(Boolean).map((token) => {
      const entry = this.findVocabularyWord(token);
      return { word: token, entry, base: entry && entry.word.toLowerCase() !== token.toLowerCase() ? entry.word : null };
    });
  }
  private findVocabularyWord(token: string): Word | null {
    const word = token.trim().replace(/^["“”()-]+|["“”()-]+$/g, '').toLowerCase().replace(/’/g, "'");
    if (!word) return null;
    for (const candidate of wordCandidates(word)) {
      const found = this.d.words.getWordByText(candidate);
      if (found) return toWord(this.rows(`SELECT ${WORD} FROM word_item_data w WHERE w.id = :id`, { id: found.id })[0]!);
    }
    return null;
  }
}

/** The word that fills the *** gap, taken from the full sentence at the same position. */
function blankAnswer(s: SentenceItemData, word: string): string {
  const parts = (s.sentence ?? '').split(' ');
  const full = (s.sentence2 ?? '').split(' ');
  const i = parts.findIndex((p) => p.includes('***'));
  return noPunctuation(i >= 0 && parts.length === full.length ? full[i]! : word) || word;
}

/** The word itself first, then the base forms it could be. */
export function wordCandidates(word: string): string[] {
  const out = new Set([word]);
  let b = word;
  for (const suffix of ["'s", "n't", "'re", "'ll", "'ve", "'d", "'m"]) {
    if (b.endsWith(suffix) && b.length > suffix.length) {
      b = b.slice(0, -suffix.length);
      out.add(b);
      if (suffix === "n't") { if (b === 'ca') out.add('can'); else if (b === 'wo') out.add('will'); }
      break;
    }
  }
  const add = (s: string) => { if (s.length >= 2) out.add(s); };
  const cut = (n: number) => b.slice(0, -n);
  if (b.endsWith('ies')) add(`${cut(3)}y`);
  else if (b.endsWith('ves')) { add(`${cut(3)}f`); add(`${cut(3)}fe`); }
  else if (b.endsWith('es')) { add(cut(2)); add(cut(1)); }
  else if (b.endsWith('s') && !b.endsWith('ss')) add(cut(1));
  if (b.endsWith('ied')) add(`${cut(3)}y`);
  else if (b.endsWith('ed')) {
    add(cut(2)); add(cut(1));
    if (b.length > 4 && b.at(-3) === b.at(-4)) add(cut(3));
  } else if (b.endsWith('ing')) {
    add(cut(3)); add(`${cut(3)}e`);
    if (b.length > 5 && b.at(-4) === b.at(-5)) add(cut(4));
  }
  return [...out];
}
