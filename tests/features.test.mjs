// The saved side of functions of the Android app that have a page of their own in the web and PC version.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCopy } from './nodeDb.mjs';
import { LocalBackend } from '../packages/data/src/backend/index.ts';

const db = openCopy();
const b = new LocalBackend(db);
const one = (sql) => Object.values(db.all(sql)[0])[0];
const pron = (quality) => ({ pronunciationQuality: quality, fluencyQuality: 1, intonationQuality: 0, results: null, phonemesProbabilities: [1], englishLevel: 'ADVANCED', audioFile: null });

test('the word of the widget stays for the day, changes when it is skipped and comes first in its practice', () => {
  const word = b.words.getWidgetWord();
  assert.ok(word.word && word.meaning);
  assert.equal(b.words.getWidgetWord().id, word.id);
  const list = b.words.getWordsToLearn(5, word.id);
  assert.equal(list[0].id, word.id);
  assert.equal(new Set(list.map((w) => w.id)).size, 5);
  b.words.saveSelectedWords([{ id: word.id, skipped: true }]);
  assert.notEqual(b.words.getWidgetWord().id, word.id);
  assert.ok(!b.words.getWordsToLearn(500).some((w) => w.id === word.id), 'a skipped word is not offered again');
});

test('a words practice knows how many words were learned before it', () => {
  const [a, c] = b.words.getWordsToLearn(2);
  b.words.saveWordsPracticeResult({ wordId: a.id, trainTotal: 1, mistakeTotal: 1 });
  const { before, items } = b.words.startWordsPractice({ words: [a.id, c.id] });
  assert.deepEqual(before, { learned: 0, inProgress: 1 });
  assert.ok(items.length && new Set(items.map((x) => x.id)).size === items.length);
  b.words.saveWordsPracticeResult({ wordId: a.id, trainTotal: 60, mistakeTotal: 0 });
  assert.deepEqual(b.words.startWordsPractice({ words: [c.id] }).before, { learned: 1, inProgress: 0 });
});

test('collections and favorites know their words', () => {
  const [a, c] = b.words.getWordsToLearn(2), id = b.words.createWordsUserPack('Travel', '✈️');
  b.words.addWordToCollection(id, a.id); b.words.setFavorite(c.id, true);
  assert.deepEqual(b.words.getCollectionWordIds(id), [a.id]);
  assert.deepEqual(b.words.getCollectionWordIds(null), [c.id]);
  b.words.deleteWordFromCollection(id, a.id); b.words.setFavorite(c.id, false);
  assert.deepEqual([b.words.getCollectionWordIds(id), b.words.getCollectionWordIds(null)], [[], []]);
});

test('reports are kept until they are saved as a file', () => {
  b.misc.saveReport({ where: 'episode 1', what: 'sound', text: 'too quiet' });
  b.misc.saveReport({ where: 'chat 3', what: 'other', text: '' });
  const list = b.misc.getReports();
  assert.deepEqual(list.map((r) => r.where), ['episode 1', 'chat 3']);
  assert.ok(Date.now() - Date.parse(list[0].at) < 60_000);
});

test('after a unit: every new award once, and the next level of each kind', () => {
  assert.equal(b.progress.takeAwards().completed.length, 0);
  b.progress.addActivityTime(3600);
  const { completed, inProgress } = b.progress.takeAwards();
  assert.deepEqual(completed.map((a) => a.type), ['LORD_OF_TIME']);
  const next = inProgress.find((a) => a.type === 'LORD_OF_TIME');
  assert.ok(next.amount > 60 && next.progress === 60);
  assert.equal(new Set(inProgress.map((a) => a.type)).size, inProgress.length, 'one level of each kind');
  assert.equal(b.progress.takeAwards().completed.length, 0);
});

test('grammar: the program opened last in every level, and the last answer of a speaking task', async () => {
  const [first, second] = b.grammar.getGrammarProgramAll().levels;
  assert.equal(first.lastProgram, null);
  const p = first.programs[2], q = second.programs[0], step = p.steps.find((s) => s.type === 'SPEAKING') ?? first.programs.flatMap((x) => x.steps).find((s) => s.type === 'SPEAKING');
  b.grammar.postGrammarHistory(p.id, step.exerciseId, 'SPEAKING'); await new Promise((r) => setTimeout(r, 5)); b.grammar.postGrammarHistory(q.id, q.steps[0].exerciseId, q.steps[0].type);
  const all = b.grammar.getGrammarProgramAll();
  assert.deepEqual([all.lastLevel, all.lastProgram, all.levels[0].lastProgram, all.levels[1].lastProgram], [second.id, q.id, p.id, q.id]);
  const task = () => b.grammar.getGrammarSpeaking(step.exerciseId, p.id).tasks[0];
  assert.deepEqual([task().said, task().right], [null, false]);
  b.grammar.postGrammarSpeakingProgress(task().id, 'He go home', 60);
  assert.deepEqual([task().said, task().right], ['He go home', false]);
  await new Promise((r) => setTimeout(r, 5));
  b.grammar.postGrammarSpeakingProgress(task().id, task().answer, 100);
  assert.deepEqual([task().said, task().right], [task().answer, true]);
});

test('an episode shows its own phrases and how well they were said; a pack shows none of them', () => {
  const episodes = db.all('SELECT episodeId AS id, COUNT(*) AS n FROM phrase_pack_episode_map GROUP BY episodeId');
  for (const e of episodes) assert.equal(b.speak.getPhrasesByEpisode(e.id).length, Number(e.n), `episode ${e.id}`);
  const lines = new Set(db.all('SELECT packId FROM phrase_pack_episode_map').map((r) => r.packId));
  for (const { id } of b.speak.getPhrasePacks().packs) {
    const { phrases } = b.speak.getPhrasesByPack(id);
    assert.ok(phrases.length && phrases.every((p) => !lines.has(p.info.id) && p.info.transcription), `pack ${id}`);
  }
  const { id } = episodes[0], [phrase] = b.speak.getPhrasesByEpisode(id);
  assert.equal(b.speak.getEpisode(id).accent, null);
  b.speak.savePhraseProgress(phrase.info.id, pron(90));
  assert.ok(Math.abs(b.speak.getEpisode(id).accent - 90 / Number(episodes[0].n)) < 1e-9, 'phrases without a try count as 0');
});

test('an episode is won with 80 % in the Loscar mode', () => {
  const course = b.speak.getCourses()[0], [e1, e2] = b.speak.getCourse(course.courseId).episodes.map((e) => e.info.id);
  const won = () => b.speak.getCourses().find((c) => c.courseId === course.courseId).episodesFinished;
  b.speak.saveEpisodeInfoProgress({ episodeId: e1, trainingQuality: 100, oscarQuality: 79 });
  assert.equal(won(), 0);
  b.speak.saveEpisodeInfoProgress({ episodeId: e1, oscarQuality: 85 }); b.speak.saveEpisodeInfoProgress({ episodeId: e2, oscarQuality: 80 });
  assert.equal(won(), 2);
  assert.equal(b.speak.getEpisode(e1).progress.trainingQuality, 100, 'the other results stay');
});

test('the lines of an episode carry their phrase and the hints of the first use', () => {
  const lines = Number(one("SELECT COUNT(*) FROM segment_data_info_info WHERE wizardID IS NOT NULL AND wizardID <> ''"));
  const all = b.speak.getCourses().flatMap((c) => b.speak.getCourse(c.courseId).episodes).flatMap((e) => b.speak.getEpisode(e.info.id).segments);
  assert.ok(lines > 0 && all.some((s) => s.wizard));
  assert.ok(all.some((s) => s.phraseId && s.transcription));
});

test('a pronunciation item of the Journey is done when each of its phrases was said', () => {
  for (const item of db.all("SELECT itemId, id FROM journey_unit_item_info WHERE type = 'PHRASES' ORDER BY itemId LIMIT 20")) {
    const { phrases } = b.speak.getPhrasesByPack(item.id);
    phrases.slice(1).forEach((p) => b.speak.savePhraseProgress(p.info.id, pron(10)));
    assert.equal(b.journey.completeJourneyItemIfFinished(item.itemId), false, `item ${item.itemId}: one phrase is missing`);
    b.speak.savePhraseProgress(phrases[0].info.id, pron(10));
    assert.equal(b.journey.completeJourneyItemIfFinished(item.itemId), true, `item ${item.itemId}`);
  }
});

test('one level check is one row from its start to its end', () => {
  const row = { id: 0, startedAt: 1, finishedAt: null, status: 'started', declaredLevel: 'BEGINNER', correct: 0, total: 9, cefrLevel: null, appLevel: null, answers: '[]' };
  const id = b.misc.saveLevelCheck(row);
  b.misc.saveLevelCheck({ ...row, id, finishedAt: 2, status: 'completed', correct: 7, cefrLevel: 'B2', appLevel: 'ADVANCED' });
  const last = b.misc.getLatestLevelCheck();
  assert.deepEqual([last.id, last.status, last.correct, last.appLevel], [id, 'completed', 7, 'ADVANCED']);
  assert.equal(Number(one(`SELECT COUNT(*) FROM ${db.all("SELECT name FROM sqlite_master WHERE name LIKE 'level_check%'")[0].name}`)), 1);
});
