/** Ports GrammarRepository. Completion is derived from the saved progress, since Android never changes `state`. */
import type { GrammarProgramPractice } from '../generated/entities.ts';
import { transaction } from '../room.ts';
import type { StreakRepository } from './state.ts';
import { roomDate, type Daos } from './util.ts';
import { shuffled } from './words.ts';

export type GrammarKind = 'THEORY' | 'TOPIC' | 'SPEAKING';
export interface GrammarStep { exerciseId: number; type: GrammarKind; started: boolean; completed: boolean }
export interface GrammarProgramItem { id: number; name: string; steps: GrammarStep[]; completed: number }
/** `lastProgram`: the one of this level that was opened last. */
export interface GrammarLevel { id: number; name: string; programs: GrammarProgramItem[]; total: number; completed: number; lastProgram: number | null }
export interface GrammarNext { programId: number; exerciseId: number; type: GrammarKind }
export interface GrammarExercise { id: number; sentence: string; options: string[]; correct: string }
/** `said`: the last answer, null when there is none. */
export interface GrammarSpeakingTask { id: number; instruction: string; show: string; answer: string; said: string | null; right: boolean }

export class GrammarRepository {
  private readonly d: Daos;
  private readonly streaks: StreakRepository;
  constructor(d: Daos, streaks: StreakRepository) { this.d = d; this.streaks = streaks; }

  getGrammarProgramAll(): { lastLevel: number; lastProgram: number | null; levels: GrammarLevel[] } {
    const g = this.d.grammar;
    // the progress of all exercises in three grouped queries, not one query per exercise
    const count = (sql: string) => new Map(this.d.db.all(sql).map((r) => [r.id as number, [Number(r.done), Number(r.total)] as const]));
    const theory = count('SELECT theoryId AS id, 1 AS done, 1 AS total FROM grammar_theory_progress');
    const topic = count(`SELECT i.topicId AS id, COUNT(p.exerciseItem) AS done, COUNT(*) AS total FROM grammar_topic_exercise_item i
      LEFT JOIN grammar_topic_progress p ON p.exerciseItem = i.id GROUP BY i.topicId`);
    const speaking = count(`SELECT i.speakingId AS id, COUNT(p.phraseId) AS done, COUNT(*) AS total FROM grammar_sp_info i
      LEFT JOIN (SELECT DISTINCT phraseId FROM grammar_phrase_progress) p ON p.phraseId = i.id WHERE i.isUsersPhrase = 1 GROUP BY i.speakingId`);
    const step = (p: GrammarProgramPractice): GrammarStep => {
      const type = p.exerciseType as GrammarKind;
      const [done, total] = { THEORY: theory, TOPIC: topic, SPEAKING: speaking }[type].get(p.exerciseId) ?? [0, 0];
      return { exerciseId: p.exerciseId, type, started: done > 0, completed: p.state === 'COMPLETED' || (total > 0 && done >= total) };
    };
    const levels = g.getCefrLevels().map((level): GrammarLevel => {
      const programs = g.getProgramsByLevel(level.id).map((p): GrammarProgramItem => {
        const steps = g.getProgramPracticeList(p.id).map(step);
        return { id: p.id, name: p.name, steps, completed: steps.filter((s) => s.completed).length };
      });
      return {
        id: level.id, name: level.name, programs, total: programs.reduce((n, p) => n + p.steps.length, 0),
        completed: programs.reduce((n, p) => n + p.completed, 0), lastProgram: g.getLastHistoryInRange(programs.map((p) => p.id))?.programId ?? null,
      };
    });
    const last = g.getLastHistory();
    const program = last ? g.getProgram(last.programId) : null;
    return { lastLevel: program?.cefrLevel ?? levels[0]?.id ?? 1, lastProgram: program?.id ?? null, levels };
  }

  private next(programId: number, exerciseId: number, type: GrammarKind): GrammarNext | null {
    const id = this.d.grammar.getProgramPractice(programId, exerciseId, type)?.nextPracticeId;
    const p = id ? this.d.grammar.getProgramPracticeById(id) : null;
    return p ? { programId: p.programId, exerciseId: p.exerciseId, type: p.exerciseType as GrammarKind } : null;
  }
  private name(programId: number): string { return this.d.grammar.getProgram(programId)?.name ?? ''; }

  getGrammarTheory(id: number, programId: number): { name: string; html: string; next: GrammarNext | null } {
    const t = this.d.grammar.getTheory(id);
    if (!t) throw new Error(`no grammar theory ${id}`);
    return { name: this.name(programId), html: t.data || t.dataEn || '', next: this.next(programId, id, 'THEORY') };
  }
  getGrammarTopic(id: number, programId: number): { name: string; theoryId: number | null; items: GrammarExercise[]; next: GrammarNext | null } {
    const g = this.d.grammar;
    const topic = g.getTopic(id);
    if (!topic) throw new Error(`no grammar topic ${id}`);
    return {
      name: this.name(programId), theoryId: topic.theoryId, next: this.next(programId, id, 'TOPIC'),
      items: g.getTopicItem(id).flatMap((i): GrammarExercise[] => {
        const data = g.getTopicItemData(i.id);
        if (!data) return [];
        const options = data.optionWords.split('|'); // the first option is the right one
        return [{ id: i.id, sentence: data.sentence, correct: options[0]!, options: shuffled(options) }];
      }),
    };
  }
  getGrammarSpeaking(id: number, programId: number): { name: string; theoryId: number | null; tasks: GrammarSpeakingTask[]; next: GrammarNext | null } {
    const info = this.d.grammar.getSpeakingInfo(id);
    if (!info) throw new Error(`no grammar speaking ${id}`);
    return {
      name: info.title || this.name(programId), theoryId: info.theoryId, next: this.next(programId, id, 'SPEAKING'),
      tasks: this.d.grammar.getSpeakingPhrases(id).filter((p) => p.phraseInfo.isUsersPhrase).map((p) => ({
        id: p.phraseInfo.id, instruction: p.content.textLocalized || p.content.textSource, show: p.content.textToShow,
        answer: p.content.englishSentence, said: p.progress?.recognizedText ?? null, right: p.progress?.quality === 100,
      })),
    };
  }

  postGrammarHistory(programId: number, itemId: number, itemType: GrammarKind): void {
    const now = roomDate();
    this.d.grammar.addHistory({ id: 0, programId, itemId, itemType, createdAt: now, updatedAt: now });
  }
  postGrammarTheoryProgress(theoryId: number): void {
    this.d.grammar.saveGrammarTheoryProgress({ theoryId, createdAt: roomDate() });
    this.streaks.markToday();
  }
  postGrammarTopicProgress(exerciseItem: number, trainTotal: number, mistakeTotal: number): void {
    transaction(this.d.db, () => {
      const before = this.d.grammar.getTopicProgress(exerciseItem);
      this.d.grammar.setTopicProgress({
        exerciseItem, trainTotal: (before?.trainTotal ?? 0) + trainTotal, mistakeTotal: (before?.mistakeTotal ?? 0) + mistakeTotal });
      this.streaks.markToday();
    });
  }
  postGrammarSpeakingProgress(phraseId: number, recognizedText: string, quality: number): void {
    transaction(this.d.db, () => {
      this.d.grammar.saveSpeakingPhraseProgress({ id: 0, phraseId, recognizedText, quality, createdAt: roomDate() });
      this.streaks.markToday();
    });
  }
}
