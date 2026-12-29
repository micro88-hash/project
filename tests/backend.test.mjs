import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCopy } from './nodeDb.mjs';
import { LocalBackend } from '../packages/data/src/backend/index.ts';

const db = openCopy();
const b = new LocalBackend(db);
const pron = { pronunciationQuality: 82.5, fluencyQuality: 70, intonationQuality: 0, results: [{ word: 'x' }], phonemesProbabilities: [0.5], englishLevel: 'B2', audioFile: null };

test('a fresh database starts at the first item of the user level', () => {
  const j = b.journey.getJourney();
  const items = j.section.units.flatMap((u) => u.items);
  assert.equal(items.filter((i) => i.state === 'CURRENT').length, 1);
  assert.equal(items[0].state, 'CURRENT');
  assert.equal(j.streaksCount, 0);
  assert.ok(j.next);
});

test('journey unit 1 can be completed with real practice results', () => {
  const unit = b.journey.getJourney().section.units[0];
  for (const item of unit.items) {
    const current = b.journey.getJourney().section.units.flatMap((u) => u.items).find((i) => i.state === 'CURRENT');
    assert.equal(current.itemId, item.itemId, `expected ${item.type} ${item.itemId} to be current`);
    switch (item.type) {
      case 'WORDS': case 'WORDS_IN_PROGRESS': {
        const words = b.words.getWordsToLearn(5);
        assert.equal(words.length, 5);
        b.words.startJourneyWords(item.itemId, words.map((w) => w.id));
        const p = b.words.getJourneyWordsPracticeData(item.itemId, item.type);
        assert.ok(p.items.length >= 15, `${p.items.length} exercises`);
        for (const w of words) b.words.saveWordsPracticeResult({ wordId: w.id, trainTotal: 4, mistakeTotal: 1 });
        b.journey.completeJourneyItem(item.itemId);
        break;
      }
      case 'FREE_SPEAKING': {
        let { chat, next } = b.speak.openTutorChat(item.id);
        assert.equal(next.state, null);
        chat = b.speak.commitTutorTurn(chat.chatId, { text: 'Hi! What do you do?', state: '{}' });
        assert.ok(!b.journey.completeJourneyItemIfFinished(item.itemId));
        for (let i = 0; i < chat.totalTasks; i++) {
          const r = b.speak.saveFreeSpeakingProgress(chat.chatId, { text: 'I am a teacher', quality: 90, audio: null, grammar: {
            similarity: 1, corrected_sentence: 'I am a teacher', inserts: [], deletions: [], replaces: [], equals: [], recognized_sentence_list: ['i', 'am'],
            improved_sentence_list: ['i', 'am'], nativeness: null, goal_completed: true } });
          assert.equal(r.next === null, i === chat.totalTasks - 1);
          if (r.next) { assert.equal(r.next.state, '{}'); b.speak.commitTutorTurn(chat.chatId, { text: 'And then?', state: '{}' }); }
        }
        assert.ok(b.speak.openTutorChat(item.id).chat.completed);
        assert.ok(b.journey.completeJourneyItemIfFinished(item.itemId), 'free speaking progress is keyed by topic id');
        break;
      }
      case 'EPISODES': {
        const e = b.speak.getEpisode(item.id);
        assert.ok(e.audio && e.segments.some((s) => s.recognition));
        b.speak.saveEpisodeInfoProgress({ episodeId: item.id, trainingQuality: 80, segments: [{ segmentId: e.segments[0].id, file: null, recognizedText: 'x', quality: 80 }] });
        assert.ok(b.journey.completeJourneyItemIfFinished(item.itemId));
        break;
      }
      case 'PHRASES': {
        const { phrases } = b.speak.getPhrasesByPack(item.id);
        phrases.forEach((p) => b.speak.savePhraseProgress(p.info.id, pron));
        assert.ok(b.journey.completeJourneyItemIfFinished(item.itemId));
        break;
      }
      case 'CHATS': {
        const level = item.isGuidedSpeaking ? 'GUIDED_SPEAKING' : (item.englishLevel || 'BEGINNER');
        const c = b.speak.getChatDetails(item.id, level);
        assert.ok(c.phrases.length > 0, `chat ${item.id} ${level} has phrases`);
        for (const p of c.phrases.filter((x) => x.info.isUserPhrase)) {
          b.speak.saveChatPhraseProgress({ phraseId: p.info.id, difficulty: level, text: 'x', quality: 75, audio: '', pronunciation: pron, grammar: null });
        }
        assert.ok(b.journey.completeJourneyItemIfFinished(item.itemId));
        break;
      }
      default: b.journey.completeJourneyItem(item.itemId);
    }
  }
  assert.equal(b.journey.getJourney().section.units[0].completed, true);
  assert.equal(b.journey.getJourney().unitsPassedCount, 1);
});

test('profile, streak and achievements follow the saved progress', () => {
  const p = b.progress.getProfile();
  assert.equal(p.currentStreak, 1);
  assert.equal(p.week.filter((d) => d.state === 'ACTIVE').length, 1);
  assert.deepEqual(b.progress.takeNewAchievements(), []);
  b.progress.addActivityTime(3500); b.progress.addActivityTime(125);
  assert.equal(b.progress.getProfile().minutes, 60);
  const first = db.all("SELECT level, amount FROM achievement_level_info WHERE type = 'LORD_OF_TIME' ORDER BY amount")[0];
  assert.equal(first.amount, 60);
  assert.deepEqual(b.progress.takeNewAchievements().map((a) => [a.type, a.level]), [['LORD_OF_TIME', first.level]]);
  assert.deepEqual(b.progress.takeNewAchievements(), [], 'each level is reported once');
});

test('every episode, chat, phrase pack, tip, grammar exercise and watch lesson opens', () => {
  const n = { episodes: 0, tips: 0, chats: 0, packs: 0, grammar: 0, watch: 0, empty: [] };
  for (const c of b.speak.getCourses()) for (const e of b.speak.getCourse(c.courseId).episodes) {
    const x = b.speak.getEpisode(e.info.id); n.episodes++; n.tips += b.speak.getEpisodeTips(e.info.id).tips.length;
    if (!x.segments.length) n.empty.push(`episode ${e.info.id}`);
  }
  for (const p of b.speak.getReadingChats()) for (const c of p.chats) for (const level of ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'GUIDED_SPEAKING']) {
    n.chats++; if (!b.speak.getChatDetails(c.chat.id, level).phrases.length) n.empty.push(`chat ${c.chat.id} ${level}`);
  }
  for (const p of b.speak.getPhrasePacks().packs) { n.packs++; if (!b.speak.getPhrasesByPack(p.id).phrases.length) n.empty.push(`pack ${p.id}`); }
  for (const l of b.grammar.getGrammarProgramAll().levels) for (const p of l.programs) for (const s of p.steps) {
    n.grammar++;
    if (s.type === 'THEORY') assert.ok(b.grammar.getGrammarTheory(s.exerciseId, p.id).html);
    else if (s.type === 'TOPIC') { if (!b.grammar.getGrammarTopic(s.exerciseId, p.id).items.length) n.empty.push(`topic ${s.exerciseId}`); }
    else if (!b.grammar.getGrammarSpeaking(s.exerciseId, p.id).tasks.length) n.empty.push(`speaking ${s.exerciseId}`);
  }
  for (const r of db.all("SELECT DISTINCT id FROM journey_unit_item_info WHERE type = 'WATCH_VIDEO'")) {
    n.watch++; if (!b.misc.getWatchLesson(r.id)?.segments.length) n.empty.push(`watch ${r.id}`);
  }
  console.log(JSON.stringify(n));
});

test('words: lists, collections, favorites, sentence lookup', () => {
  const home = b.words.getWordsData();
  assert.ok(home.categories.flatMap((c) => c.packs).length > 100);
  const pack = home.categories[0].packs[0];
  const list = b.words.getWords('PACKS', pack.id);
  assert.ok(list.words.every((w) => w.meaning), 'every pack word has a meaning');
  const id = b.words.createWordsUserPack('Mine', '⭐');
  assert.ok(id >= 1_000_000);
  b.words.addWordToCollection(id, list.words[0].id); b.words.addWordToCollection(id, list.words[0].id);
  assert.equal(b.words.getWords('USER_PACKS', id).words.length, 1);
  b.words.setFavorite(list.words[1].id, true);
  assert.equal(b.words.getWordsData().favorites.total, 1);
  b.words.deleteCollection(id);
  assert.equal(b.words.getUserPacks().length, 0);
  const s = b.words.sentenceToWords("Nice to meet you! Where aren't the cities?");
  assert.equal(s.length, 8);
  assert.equal(s.at(-1).base, 'city');
});
