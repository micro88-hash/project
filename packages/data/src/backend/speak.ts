/** Ports the speaking part of SpeakRepository. Every save* here is learning progress, so it also marks the streak day. */
import type {
  Benefits, ChatPhraseContent, ChatPhraseInfo, ChatPhraseProgress, CourseDataInfo, EpisodeInfo, EpisodeInfoProgressInfo,
  FreeSpeakingCategoryInfo, FreeSpeakingChatMessage, FreeSpeakingItemInfo, FreeSpeakingItemProgress,
  FreeSpeakingProgramSectionInfo, PhrasePackInfo, PronunciationPhraseInfo, PronunciationProgress, ReadingChat,
  ReadingChatPartnerInfo, SegmentProgressInfo, SpeakPhrasesPacksCategory, TranscriptionElementInfo,
} from '../generated/entities.ts';
import { query, transaction } from '../room.ts';
import type { AppStateRepository, StreakRepository } from './state.ts';
import { commaList, EPISODE_PHRASES, roomDate, transcriptionOf, type Daos } from './util.ts';

export type ChatDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'GUIDED_SPEAKING';
export const CHAT_DIFFICULTIES: ChatDifficulty[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'GUIDED_SPEAKING'];

/** The Kotlin GrammarDiff / server JSON of a learner sentence compared with its correction (snake_case). */
export interface GrammarResult {
  corrected_sentence: string | null; similarity: number | null; goal_completed?: boolean | null;
  inserts: unknown[] | null; deletions: unknown[] | null; replaces: unknown[] | null; equals: unknown[] | null;
  recognized_sentence_list: string[] | null; improved_sentence_list: string[] | null;
  nativeness?: { native: boolean; level: string | null; native_phrase: string | null; user_phrase: string | null } | null;
}
export interface PronunciationSave {
  pronunciationQuality: number; fluencyQuality: number; intonationQuality: number;
  results: unknown[] | null; phonemesProbabilities: number[] | null; englishLevel: string; audioFile: string | null;
}
export interface Topic { info: FreeSpeakingItemInfo; progress: FreeSpeakingItemProgress | null }
export interface TopicCategory { info: FreeSpeakingCategoryInfo; topics: Topic[] }
export interface TopicSection { info: FreeSpeakingProgramSectionInfo; topics: Topic[] }
export interface TutorChat {
  chatId: number; topic: FreeSpeakingItemInfo; messages: FreeSpeakingChatMessage[]; task: string | null;
  totalTasks: number; tasksCompleted: number; completed: boolean; progress: FreeSpeakingItemProgress | null;
}
/** What the tutor worker needs for the next partner message. state === null means: open the conversation. */
export interface TutorTurnRequest { chatId: number; itemId: number; state: string | null; text: string | null; level: 'A2' | 'B1' | 'C1' }
export interface ChatProgress { level: ChatDifficulty; quality: number; completed: boolean }
export interface ChatPreview { chat: ReadingChat; progress: ChatProgress[] }
export interface ChatPartner { partner: ReadingChatPartnerInfo; chats: ChatPreview[] }
export interface ChatPhrase { info: ChatPhraseInfo; content: ChatPhraseContent; progress: ChatPhraseProgress | null }
export interface ReadingChatDetails {
  chat: ReadingChat; partner: ReadingChatPartnerInfo | null; difficulty: ChatDifficulty; phrases: ChatPhrase[];
}
export interface Phrase { info: PronunciationPhraseInfo; progress: PronunciationProgress | null }
export interface PackPreview extends PhrasePackInfo { categories: number[]; total: number; passed: number; quality: number | null }
/** `episodesFinished`: with at least 80 % in the Loscar mode. */
export interface CoursePreview extends CourseDataInfo { episodes: number; episodesFinished: number }
export interface CourseDetails { info: CourseDataInfo; benefits: Benefits[]; episodes: { info: EpisodeInfo; progress: EpisodeInfoProgressInfo | null; accent: number | null }[] }
export interface Segment {
  id: number; startTime: number; endTime: number; recognition: boolean; position: number; text: string; translation: string;
  audio: string | null; hiddenWords: string[]; listenAndSpeak: string[];
  aligned: { start: number; end: number; word: string }[]; transcription: string | null;
  /** The pronunciation phrase of the segment. */
  phraseId: number | null;
  /** A first-use hint that belongs to this line. */
  wizard: string | null;
}
export interface Episode {
  id: number; name: string; duration: number; audio: string | null; nativeAudio: string | null; cover: string | null;
  courseId: number | null; courseTitle: string | null; readAndSpeakOnly: boolean; tipsCount: number; segments: Segment[];
  progress: EpisodeInfoProgressInfo | null; segmentProgress: SegmentProgressInfo[];
  /** How well its phrases are pronounced (0 to 100), null before the first try. */
  accent: number | null;
}
export interface Tip { id: number; name: string; duration: number; video: string | null; completed: boolean; segments: Segment[] }

const TUTOR_TASKS = [
  'Answer the question in a full sentence.',
  'Add one more detail to your answer.',
  'Give a reason in your answer.',
  'Answer with two sentences.',
  'Use a describing word (adjective) in your answer.',
  'Say how you feel about it.',
];
const tutorStateKey = (chatId: number) => `tutor_chat:${chatId}`;
const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

// C2 -> 5 and C1 -> 6 look swapped, but Android writes its averages with this table and the DB is shared.
const CEFR: Record<string, number> = { A1: 1, A2: 2, B1: 3, B2: 4, C2: 5, C1: 6 };
const cefrLevel = (n: number) => (n < 1.5 ? 'A1' : n < 2.5 ? 'A2' : n < 3.5 ? 'B1' : n < 4.5 ? 'B2' : n < 5.5 ? 'C1' : 'C2');

export class SpeakRepository {
  private readonly d: Daos;
  private readonly app: AppStateRepository;
  private readonly streaks: StreakRepository;
  constructor(d: Daos, app: AppStateRepository, streaks: StreakRepository) { this.d = d; this.app = app; this.streaks = streaks; }

  // ---- AI speaking -------------------------------------------------------------------------------------------

  private toTopic = (x: { item: FreeSpeakingItemInfo; progress: FreeSpeakingItemProgress | null }): Topic =>
    ({ info: x.item, progress: x.progress });

  getFreeSpeakingByTopics(): TopicCategory[] {
    return this.d.speak.getAllCategoryInfo().map((info) => (
      { info, topics: this.d.speak.getItemsForCategory(info.id).map(this.toTopic) }));
  }
  getFreeSpeakingProgram(): TopicSection[] {
    return this.d.speak.getAllSectionInfo().map((info) => (
      { info, topics: this.d.speak.getSectionOrderedItems(info.id).map(this.toTopic) }));
  }

  /** Opens (or creates) the chat of a topic. `next` is set when the partner still has to say its first message. */
  openTutorChat(topicId: number): { chat: TutorChat; next: TutorTurnRequest | null } {
    return transaction(this.d.db, () => {
      if (!this.d.speak.getFreeSpeakingItemChatMap(topicId)) {
        this.d.speak.putFreeSpeakingItemChatMap({ chatId: 0, itemId: topicId });
      }
      const chat = this.tutorChat(this.d.speak.getFreeSpeakingItemChatMap(topicId)!.chatId);
      const last = chat.messages.at(-1);
      // no partner message yet, or the app closed while the partner was answering
      return { chat, next: !last || last.isUserPhrase ? this.turnRequest(chat) : null };
    });
  }

  private tutorChat(chatId: number): TutorChat {
    const x = this.d.speak.getFreeSpeakingChatDetails(chatId);
    if (!x) throw new Error(`chat room id is invalid: ${chatId}`);
    const messages = (x.messages ?? []).sort((a, b) => a.id - b.id);
    const tasksCompleted = messages.filter((m) => m.isAiTaskCompleted).length;
    return {
      chatId, topic: x.room, messages, task: messages.findLast((m) => !m.isUserPhrase)?.aiTask ?? null,
      totalTasks: x.room.goalsCount, tasksCompleted, completed: x.room.goalsCount <= tasksCompleted,
      progress: this.d.speak.getFreeSpeakingProgress(x.room.id),
    };
  }
  private turnRequest(chat: TutorChat): TutorTurnRequest {
    const text = chat.messages.findLast((m) => m.isUserPhrase)?.message ?? null;
    const state = text?.trim() ? this.app.get(tutorStateKey(chat.chatId)) : null;
    const level = ({ BEGINNER: 'A2', INTERMEDIATE: 'B1', ADVANCED: 'C1' } as const)[this.app.englishLevel()];
    return { chatId: chat.chatId, itemId: chat.topic.id, state, text, level };
  }

  /** Saves what the learner said and the topic's progress. The partner's answer follows in commitTutorTurn. */
  saveFreeSpeakingProgress(chatId: number, p: { text: string; quality: number; audio: string | null; grammar: GrammarResult | null }):
  { chat: TutorChat; next: TutorTurnRequest | null } {
    return transaction(this.d.db, () => {
      const g = p.grammar;
      this.d.speak.saveFreeSpeakingChat({
        id: 0, chatId, isUserPhrase: true, audio: p.audio, video: null, preview: null, message: p.text, quality: p.quality,
        correctedText: g?.corrected_sentence ?? null, similarity: g?.similarity ?? null, aiTask: null,
        isAiTaskCompleted: g?.goal_completed ?? false,
        inserts: g?.inserts ?? null, deletions: g?.deletions ?? null, replaces: g?.replaces ?? null, equals: g?.equals ?? null,
        recognizedSentenceList: g?.recognized_sentence_list ?? null, improvedSentenceList: g?.improved_sentence_list ?? null,
        nativeness: g?.nativeness ?? null,
      });
      const chat = this.tutorChat(chatId);
      const mine = chat.messages.filter((m) => m.isUserPhrase);
      const native = mine.filter((m) => m.nativeness?.native === true).length;
      const progress: FreeSpeakingItemProgress = {
        itemId: chat.topic.id, goalsPassed: chat.tasksCompleted, quality: avg(mine.map((m) => m.quality ?? 0)),
        wordsSpoken: new Set(mine.flatMap((m) => m.recognizedSentenceList ?? [])).size, completed: chat.completed,
        averageLevel: cefrLevel(avg(mine.map((m) => CEFR[m.nativeness?.level ?? ''] ?? 3))),
        nativeness: Math.trunc((native * 100) / mine.length),
      };
      this.d.speak.saveFreeSpeakingProgress(progress);
      this.streaks.markToday();
      if (chat.completed) {
        this.addPartnerMessage(chatId, 'I had a wonderful time chatting with you. Hope you have a great weekend!', 'Say thank you politely.');
        return { chat: this.tutorChat(chatId), next: null };
      }
      return { chat: { ...chat, progress }, next: this.turnRequest(chat) };
    });
  }
  private addPartnerMessage(chatId: number, message: string, aiTask: string): void {
    this.d.speak.saveFreeSpeakingChat({
      id: 0, chatId, isUserPhrase: false, audio: null, video: null, preview: null, message, quality: null, correctedText: null,
      similarity: null, aiTask, isAiTaskCompleted: false, inserts: null, deletions: null, replaces: null, equals: null,
      recognizedSentenceList: null, improvedSentenceList: null, nativeness: null,
    });
  }
  commitTutorTurn(chatId: number, turn: { text: string; state: string }): TutorChat {
    return transaction(this.d.db, () => {
      const chat = this.tutorChat(chatId);
      const turns = chat.messages.filter((m) => m.isUserPhrase).length;
      this.app.put(tutorStateKey(chatId), turn.state);
      const task = turns === 0
        ? (this.d.speak.getFreeSpeakingOpeningTask(chat.topic.id) ?? TUTOR_TASKS[0]!)
        : TUTOR_TASKS[turns % TUTOR_TASKS.length]!;
      this.addPartnerMessage(chatId, turn.text, task);
      return this.tutorChat(chatId);
    });
  }
  deleteFreeSpeakingChat(topicId: number): void {
    transaction(this.d.db, () => {
      const map = this.d.speak.getFreeSpeakingItemChatMap(topicId);
      if (map) this.d.appState.delete(tutorStateKey(map.chatId));
      this.d.speak.deleteFreeSpeakingChatItem(topicId);
    });
  }

  // ---- Reading chats -----------------------------------------------------------------------------------------

  getReadingChats(): ChatPartner[] {
    return this.d.speak.getAllChatPartnerInfo().map((partner) => ({
      partner,
      chats: this.d.speak.getReadingChatOrdered(partner.id).map((chat) => ({ chat, progress: this.chatProgress(chat.id) })),
    }));
  }
  private chatProgress(chatId: number): ChatProgress[] {
    return CHAT_DIFFICULTIES.flatMap((level): ChatProgress[] => {
      const mine = this.d.speak.getOrderedChatPhraseInfo(chatId, level).filter((p) => p.isUserPhrase);
      const passed = mine.filter((p) => p.progressId !== null);
      if (!passed.length) return [];
      const quality = avg(passed.map((p) => this.d.speak.getChatPhraseProgress(p.progressId!).quality));
      return [{ level, quality, completed: passed.length === mine.length }];
    });
  }
  getChatDetails(chatId: number, difficulty: ChatDifficulty): ReadingChatDetails {
    const chat = this.d.speak.getReadingChat(chatId);
    if (!chat) throw new Error(`chat id is not available: ${chatId}`);
    return {
      chat, difficulty, partner: chat.partnerId === null ? null : this.d.speak.getChatPartnerInfo(chat.partnerId),
      phrases: this.d.speak.getOrderedChatPhraseInfo(chatId, difficulty).map((info) => ({
        info, content: this.d.speak.getChatPhraseContent(info.id, difficulty),
        progress: info.progressId === null ? null : this.d.speak.getChatPhraseProgress(info.progressId),
      })),
    };
  }
  saveChatPhraseProgress(p: {
    phraseId: number; difficulty: ChatDifficulty; text: string; quality: number; audio: string;
    pronunciation: PronunciationSave | null; grammar: GrammarResult | null;
  }): ReadingChatDetails {
    return transaction(this.d.db, () => {
      const g = p.grammar;
      const id = this.d.speak.saveChatPhraseProgress({
        id: 0, phraseId: p.phraseId, recognizedText: p.text, quality: p.quality, audioSource: p.audio, videoSource: null,
        preview: null, createdAt: roomDate(), pronunciationResult: p.pronunciation?.results ?? null,
        phonemesProbabilities: p.pronunciation?.phonemesProbabilities ?? null,
        guidedSpeakingCorrectedText: g?.corrected_sentence ?? null, guidedSpeakingSimilarity: g?.similarity ?? null,
        guidedSpeakingInserts: g?.inserts ?? null, guidedSpeakingDeletions: g?.deletions ?? null,
        guidedSpeakingReplaces: g?.replaces ?? null, guidedSpeakingEquals: g?.equals ?? null,
        guidedSpeakingRecognizedSentenceList: g?.recognized_sentence_list ?? null,
        guidedSpeakingImprovedSentenceList: g?.improved_sentence_list ?? null,
      });
      this.d.speak.updateChatPhraseInfo(p.phraseId, p.difficulty, id);
      this.streaks.markToday();
      return this.getChatDetails(this.d.speak.getChatPhraseInfo(p.phraseId, p.difficulty)!.chatId, p.difficulty);
    });
  }
  deleteChat(chatId: number, difficulty: ChatDifficulty): void {
    const ids = this.d.speak.getOrderedChatPhraseInfo(chatId, difficulty).flatMap((p) => (p.progressId === null ? [] : [p.progressId]));
    if (ids.length) this.d.speak.deleteProgress(ids); // the foreign key clears progressId in chat_phrase_info
  }

  // ---- Phrase packs ------------------------------------------------------------------------------------------

  getPhrasePacks(): { packs: PackPreview[]; categories: SpeakPhrasesPacksCategory[] } {
    // one grouped query instead of one query per pack
    const totals = new Map(this.d.db.all(`SELECT i.packId, COUNT(*) AS total, COUNT(p.phraseId) AS passed,
      AVG(p.pronunciationQuality) AS quality FROM pronunciation_phrase_info i
      LEFT JOIN pronunciation_progress p ON p.phraseId = i.id WHERE i.id NOT IN (${EPISODE_PHRASES}) GROUP BY i.packId`).map((r) => [r.packId as number, r]));
    const packs = this.d.speak.getAllPhrasePacks().map((p) => {
      const t = totals.get(p.id);
      return {
        ...p, categories: this.d.speak.getSpeakPhraseCategoriesByPackId(p.id), total: Number(t?.total ?? 0),
        passed: Number(t?.passed ?? 0), quality: (t?.quality ?? null) as number | null,
      };
    });
    return { packs, categories: this.d.speak.getSpeakPhraseCategories() };
  }
  getPhrasesByPack(packId: number): { pack: PhrasePackInfo | null; phrases: Phrase[] } {
    return { pack: this.d.speak.getAllPhrasePacks().find((p) => p.id === packId) ?? null, phrases: this.phrases(packId, false) };
  }
  getPhrasesByEpisode(episodeId: number): Phrase[] { return this.phrases(episodeId, true); }
  /** An episode and a pack can have the same number: the phrases of both carry it as `packId`. */
  private phrases(id: number, ofEpisode: boolean): Phrase[] {
    const lines = new Set(this.d.speak.getPhraseIdsByEpisodeId(id));
    return this.d.speak.getPhrasesByPack(id).filter((p) => lines.has(p.info.id) === ofEpisode).sort((a, b) => (a.info.position ?? 0) - (b.info.position ?? 0))
      .map((p) => ({ ...p, info: { ...p.info, transcription: transcriptionOf(p.info.id, p.info.transcription) } }));
  }
  getTranscriptionElements(): TranscriptionElementInfo[] { return this.d.speak.getTranscriptionElement(); }

  savePhraseProgress(phraseId: number, p: PronunciationSave): void {
    transaction(this.d.db, () => {
      this.d.speak.savePronunciationProgress({
        id: 0, phraseId, pronunciationQuality: p.pronunciationQuality, fluencyQuality: p.fluencyQuality,
        intonationQuality: p.intonationQuality, audioFile: p.audioFile, results: p.results,
        phonemesProbabilities: p.phonemesProbabilities, englishLevel: p.englishLevel,
      });
      this.streaks.markToday();
    });
  }

  // ---- Courses, episodes, tips -------------------------------------------------------------------------------

  getCourses(): CoursePreview[] {
    const won = new Map(this.d.db.all(`SELECT e.courseId, COUNT(*) AS n FROM episode_info e
      JOIN episode_info_progress_info p ON p.episodeId = e.id WHERE p.oscarQuality >= 80 GROUP BY e.courseId`).map((r) => [r.courseId, Number(r.n)]));
    return this.d.speak.getAllCourses().map((c) => ({
      ...this.d.speak.getCourseById(c.id), episodes: this.d.speak.countCourseEpisodes(c.id), episodesFinished: won.get(c.id) ?? 0,
    }));
  }
  /** Phrases without a try count as 0. Android leaves this value of the progress empty while it is offline. */
  private accent(episodeId: number): number | null {
    const r = query(this.d.db, `SELECT COUNT(*) AS n, COUNT(p.phraseId) AS tried, TOTAL(p.pronunciationQuality) AS sum
      FROM phrase_pack_episode_map m LEFT JOIN pronunciation_progress p ON p.phraseId = m.packId WHERE m.episodeId = :episodeId`, { episodeId })[0]!;
    return Number(r.tried) ? Number(r.sum) / Number(r.n) : null;
  }
  getCourse(courseId: number): CourseDetails {
    return {
      info: this.d.speak.getCourseById(courseId), benefits: this.d.speak.getBenifits(courseId),
      episodes: this.d.speak.getEpisodePreviews(courseId).map((e) => ({ info: e.episodesInfo, progress: e.progress, accent: this.accent(e.episodesInfo.id) })),
    };
  }
  getEpisode(episodeId: number): Episode {
    const x = this.d.speak.getEpisodeDataInfo(episodeId);
    if (!x) throw new Error(`episode ${episodeId} is not available`);
    const e = x.episodeDataInfo;
    const info = this.d.speak.getEpisodeInfoData(episodeId);
    return {
      id: e.episodeId, name: e.name, duration: e.duration, audio: e.video, nativeAudio: e.nativeVideo,
      cover: this.d.speak.findEpisodeCover(episodeId), courseId: info?.episodeInfoData.courseId ?? null,
      courseTitle: e.courseTitle, readAndSpeakOnly: e.readAndSpeakOnly, tipsCount: info?.episodeInfoData.tipsCount ?? 0,
      segments: x.timeLine.map(toSegment).sort((a, b) => a.startTime - b.startTime),
      progress: info?.progress?.episodeInfoProgress ?? null, segmentProgress: info?.progress?.segmentsProgress ?? [],
      accent: this.accent(episodeId),
    };
  }
  /** Creates the progress row on the first save and keeps earlier values for fields that are not given. */
  saveEpisodeInfoProgress(p: {
    episodeId: number; trainingQuality?: number; oscarQuality?: number; journeyUnitId?: number;
    segments?: { segmentId: number; file: string | null; recognizedText: string; quality: number }[];
  }): void {
    const s = this.d.speak;
    transaction(this.d.db, () => {
      const before = s.findEpisodeInfoProgressInfo(p.episodeId);
      s.upsertEpisodeInfoProgressInfo({
        id: before?.id ?? 0, episodeId: p.episodeId, pronunciationQuality: before?.pronunciationQuality ?? null,
        tipsPassed: s.countPassedTips(p.episodeId), trainingQuality: p.trainingQuality ?? before?.trainingQuality ?? null,
        oscarQuality: p.oscarQuality ?? before?.oscarQuality ?? null, journeyUnitId: p.journeyUnitId ?? before?.journeyUnitId ?? null,
      });
      if (p.segments?.length) {
        s.deleteSegmentProgress(p.episodeId, p.segments.map((x) => x.segmentId));
        for (const x of p.segments) s.saveSegmentProgressInfo({ id: 0, episodeInfoProgressId: p.episodeId, ...x });
      }
      if ((p.oscarQuality ?? 0) > 0) {
        s.updateLastOscarQuality(p.episodeId, p.oscarQuality!);
        const course = s.findCourseIdForEpisode(p.episodeId);
        if (course !== null) s.updateCourseOscarFinishedCount(course, s.countCourseEpisodesWithOscar(course));
      }
      this.streaks.markToday();
    });
  }
  getEpisodeTips(episodeId: number): { episodeName: string | null; cover: string | null; tips: Tip[] } {
    const rows = this.d.speak.getEpisodeTips(episodeId);
    return {
      episodeName: rows[0]?.episodeName ?? this.d.speak.getEpisodeInfoData(episodeId)?.episodeInfoData.name ?? null,
      cover: this.d.speak.findEpisodeCover(episodeId),
      tips: rows.map((r) => {
        const t = this.d.speak.getTipDataInfo(r.id);
        return {
          id: t.tipDataInfo.tipId, name: t.tipDataInfo.name, duration: t.tipDataInfo.duration, video: t.tipDataInfo.video,
          completed: t.tipDataInfo.completed === true, segments: t.timeLine.map(toSegment).sort((a, b) => a.startTime - b.startTime),
        };
      }),
    };
  }
  /** Marks the tip completed and refreshes tipsPassed of its episode. */
  saveTipProgress(tipId: number, completed = true): void {
    const s = this.d.speak;
    transaction(this.d.db, () => {
      s.saveTipProgress(tipId, completed);
      const episodeId = s.findEpisodeIdForTip(tipId);
      if (episodeId !== null) {
        const tipsPassed = s.countPassedTips(episodeId);
        const before = s.findEpisodeInfoProgressInfo(episodeId);
        s.upsertEpisodeInfoProgressInfo(before ? { ...before, tipsPassed } : {
          id: 0, episodeId, tipsPassed, pronunciationQuality: null, trainingQuality: null, oscarQuality: null, journeyUnitId: null });
      }
      this.streaks.markToday();
    });
  }
}

function toSegment(x: {
  segmentDataInfoInfo: {
    id: number; startTime: number; endTime: number; recognition: boolean; position: number; subtitlesSource: string;
    subtitlesTarget: string; subtitlesAudio: string | null; hiddenWords: string | null; listenAndSpeak: string | null; wizardID: string | null;
  };
  alignedText: { start: number; end: number; word: string }[] | null; pronunciation: { id?: number; transcription?: string | null } | null;
}): Segment {
  const s = x.segmentDataInfoInfo;
  return {
    id: s.id, startTime: s.startTime, endTime: s.endTime, recognition: s.recognition, position: s.position, text: s.subtitlesSource,
    translation: s.subtitlesTarget, audio: s.subtitlesAudio, hiddenWords: commaList(s.hiddenWords),
    listenAndSpeak: commaList(s.listenAndSpeak), aligned: (x.alignedText ?? []).map(({ start, end, word }) => ({ start, end, word })),
    transcription: x.pronunciation?.id ? transcriptionOf(x.pronunciation.id, x.pronunciation.transcription) : null, phraseId: x.pronunciation?.id ?? null, wizard: s.wizardID,
  };
}
