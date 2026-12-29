// The learner's progress in an account: two devices and a server that counts like apps/api (modules/progress).
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openCopy } from './nodeDb.mjs';
import { LocalBackend } from '../packages/data/src/backend/index.ts';

const pron = { pronunciationQuality: 82.5, fluencyQuality: 70, intonationQuality: 0, results: [{ word: 'x' }], phonemesProbabilities: [0.5], englishLevel: 'B2', audioFile: null };
const grammar = { similarity: 1, corrected_sentence: 'I am a teacher', inserts: [], deletions: [], replaces: [], equals: [], recognized_sentence_list: ['i', 'am'],
  improved_sentence_list: ['i', 'am'], nativeness: null, goal_completed: true };
const ann = { id: 'a1', name: 'Ann', email: 'ann@example.com' };

function memory() {
  const db = new DatabaseSync(':memory:');
  return { all: (sql, b = {}) => db.prepare(sql).all(b), run: (sql, b = {}) => Number(db.prepare(sql).run(b).changes), exec: (sql) => db.exec(sql) };
}
function server() {
  const rows = new Map();
  let revision = 0;
  return {
    rows, count: (kind) => [...rows.values()].filter((r) => r.kind === kind && r.data).length,
    load: (after) => ({ changes: JSON.parse(JSON.stringify([...rows.values()].filter((r) => r.revision > after).sort((a, b) => a.revision - b.revision))), revision }),
    save(base, changes) {
      if (base !== revision) return null;
      revision++;
      for (const c of JSON.parse(JSON.stringify(changes))) rows.set(`${c.kind} ${c.key}`, { ...c, revision });
      return revision;
    },
  };
}
function device() {
  const db = openCopy(), b = new LocalBackend(db, memory);
  /** What apps/web/src/account.ts does. */
  const sync = (s, rows) => {
    let sent = 0;
    for (;;) {
      const news = s.load(b.sync.revision());
      if (news.revision > b.sync.revision()) b.sync.apply(news.changes, news.revision);
      const { changes, more } = b.sync.changes(rows);
      if (changes.length) { b.sync.saved(changes, s.save(b.sync.revision(), changes)); sent += changes.length; }
      if (!more) return sent;
    }
  };
  return { db, b, sync };
}
/** Everything that belongs to the learner. */
const learned = (d) => { const x = new LocalBackend(d.db, memory); return new Map(x.sync.changes(1e6, 1e9).changes.map((c) => [`${c.kind} ${c.key}`, JSON.stringify(c.data)])); };
const same = (a, b) => assert.deepEqual([...learned(a)].sort(), [...learned(b)].sort());
const say = (d, topic, text) => {
  const { chat } = d.b.speak.openTutorChat(topic);
  if (!chat.messages.length) d.b.speak.commitTutorTurn(chat.chatId, { text: 'Hi!', state: `state ${text}` });
  d.b.speak.saveFreeSpeakingProgress(chat.chatId, { text, quality: 90, audio: null, grammar });
  return chat.chatId;
};
const texts = (d, topic) => d.b.speak.openTutorChat(topic).chat.messages.filter((m) => m.isUserPhrase).map((m) => m.message);

function learn(d) {
  const { b } = d;
  for (const item of b.journey.getJourney().section.units[0].items) b.journey.completeJourneyItem(item.itemId);
  const words = b.words.getWordsToLearn(5);
  for (const w of words) b.words.saveWordsPracticeResult({ wordId: w.id, trainTotal: 4, mistakeTotal: 1 });
  const pack = b.words.createWordsUserPack('Trip', '✈️');
  b.words.addWordToCollection(pack, words[0].id); b.words.addWordToCollection(pack, words[1].id);
  b.words.setFavorite(words[2].id, true);
  b.speak.savePhraseProgress(1, pron);
  b.speak.saveEpisodeInfoProgress({ episodeId: 1, trainingQuality: 80, oscarQuality: 90, segments: [{ segmentId: 1, file: null, recognizedText: 'x', quality: 80 }] });
  return { words, pack, topics: b.speak.getFreeSpeakingProgram()[0].topics.map((t) => t.info?.id ?? t.id) };
}

test('nothing is sent before anybody learned', () => {
  const d = device();
  assert.equal(d.b.sync.account(), null);
  assert.equal(d.b.sync.hasProgress(), false);
  d.b.journey.getJourney();
  assert.deepEqual(d.b.sync.changes(), { changes: [], more: false });
  d.b.state.saveUsersLevel('ADVANCED'); d.b.misc.updatePreferences({ username: 'Ann' }); d.b.progress.addActivityTime(30);
  assert.equal(d.b.sync.hasProgress(), false);
  const e = device(); e.b.words.createWordsUserPack('Trip', '✈️');
  assert.equal(e.b.sync.hasProgress(), true, 'a collection is something to lose');
  d.b.words.setFavorite(7, true);
  assert.equal(d.b.sync.hasProgress(), true, 'a favorite too');
});

test('a second device gets everything, in small parts too', () => {
  const s = server(), a = device(), c = device();
  const { pack, topics } = learn(a);
  say(a, topics[0], 'I am a teacher');
  assert.equal(a.b.sync.hasProgress(), true);
  a.b.sync.begin(ann, false); c.b.sync.begin(ann, false);
  assert.ok(a.sync(s, 7) > 20);
  assert.equal(a.sync(s), 0, 'everything is there already');
  assert.equal(c.sync(s), 0, 'what came is not sent back');
  same(a, c);
  assert.deepEqual(c.b.sync.account(), ann);
  assert.equal(c.b.words.getCollectionWordIds(pack).length, 2);
  assert.deepEqual(texts(c, topics[0]), ['I am a teacher']);
  assert.deepEqual(c.db.all('PRAGMA foreign_key_check'), []);
  assert.deepEqual(c.b.journey.getJourney(), a.b.journey.getJourney());
  assert.equal(s.count('app_state_info'), learnedKinds(a, 'app_state_info'));
});
const learnedKinds = (d, kind) => [...learned(d).keys()].filter((k) => k.startsWith(`${kind} `)).length;

test('changes and deletions go in both directions', () => {
  const s = server(), a = device(), c = device();
  const { pack, words } = learn(a);
  a.b.sync.begin(ann, false); a.sync(s); c.b.sync.begin(ann, false); c.sync(s);
  c.b.words.deleteWordFromCollection(pack, words[0].id);
  c.b.words.setFavorite(words[2].id, false); c.b.words.setFavorite(words[3].id, true);
  c.b.words.updateWordsUserPack(pack, 'Flight', '✈️');
  c.sync(s); a.sync(s);
  assert.deepEqual(a.b.words.getCollectionWordIds(pack), [words[1].id]);
  assert.deepEqual(a.b.words.getCollectionWordIds(null), [words[3].id]);
  assert.equal(s.rows.get(`words_user_pack_info_info ${pack}`).data.title, 'Flight');
  a.b.words.deleteCollection(pack);
  a.sync(s); c.sync(s);
  assert.equal(s.rows.get(`words_user_pack_info_info ${pack}`).data, null);
  same(a, c);
  // practiced again: a new row with a new number takes the place of the old one
  c.b.speak.savePhraseProgress(1, { ...pron, fluencyQuality: 99 });
  c.sync(s); a.sync(s);
  assert.deepEqual(a.db.all('SELECT phraseId, fluencyQuality FROM pronunciation_progress').map((r) => ({ ...r })), [{ phraseId: 1, fluencyQuality: 99 }]);
  same(a, c);
});

test('two devices learn without a connection: nothing is lost', () => {
  const s = server(), a = device(), c = device();
  const { topics } = learn(a);
  a.b.sync.begin(ann, false); a.sync(s); c.b.sync.begin(ann, false); c.sync(s);
  // both create a collection, a chat and a result with the same new number
  const words = a.b.words.getWordsToLearn(4).map((w) => w.id);
  const pa = a.b.words.createWordsUserPack('Work', '💼'), pc = c.b.words.createWordsUserPack('Home', '🏠');
  assert.equal(pa, pc);
  a.b.words.addWordToCollection(pa, words[0]); c.b.words.addWordToCollection(pc, words[1]);
  assert.equal(say(a, topics[0], 'on the first'), say(c, topics[1], 'on the second'));
  a.b.speak.savePhraseProgress(2, pron); c.b.speak.savePhraseProgress(3, pron);
  // and both go on in the journey, one of them further
  const items = a.b.journey.getJourney().section.units[1].items;
  a.b.journey.completeJourneyItem(items[0].itemId); a.b.journey.completeJourneyItem(items[1].itemId);
  c.b.journey.completeJourneyItem(items[0].itemId);
  a.sync(s); c.sync(s); a.sync(s);
  assert.equal(c.sync(s), 0);
  same(a, c);
  for (const d of [a, c]) {
    const packs = d.db.all("SELECT id, title FROM words_user_pack_info_info WHERE title IN ('Work', 'Home') ORDER BY title DESC");
    assert.deepEqual(packs.map((p) => [p.title, d.b.words.getCollectionWordIds(p.id)]), [['Work', [words[0]]], ['Home', [words[1]]]]);
    assert.deepEqual(texts(d, topics[0]), ['on the first']);
    assert.deepEqual(texts(d, topics[1]), ['on the second']);
    assert.equal(d.db.all('SELECT * FROM pronunciation_progress WHERE phraseId IN (2, 3)').length, 2);
    const chats = d.db.all("SELECT value FROM app_state_info WHERE `key` LIKE 'tutor_chat:%' ORDER BY value");
    assert.deepEqual(chats.map((r) => r.value), ['state on the first', 'state on the second']);
    assert.deepEqual(d.b.journey.getJourney().section.units[1].items.slice(0, 3).map((i) => i.state), ['COMPLETED', 'COMPLETED', 'CURRENT']);
    assert.deepEqual(d.db.all('PRAGMA foreign_key_check'), []);
  }
});

test('the same topic, phrase and episode on both devices: the one that connects later stays, and nothing twice', () => {
  const s = server(), a = device(), c = device();
  a.b.sync.begin(ann, false); c.b.sync.begin(ann, false);
  const [topic, other, only] = a.b.speak.getFreeSpeakingProgram()[0].topics.map((t) => t.info?.id ?? t.id);
  say(c, only, 'a chat more'); // the chats about `topic` get different numbers
  for (const [d, n] of [[a, 60], [c, 70]]) {
    say(d, topic, `quality ${n}`);
    d.b.speak.savePhraseProgress(5, { ...pron, pronunciationQuality: n });
    d.b.speak.saveEpisodeInfoProgress({ episodeId: 1, oscarQuality: n, segments: [{ segmentId: 1, file: null, recognizedText: `${n}`, quality: n }] });
  }
  a.sync(s); c.sync(s); a.sync(s);
  assert.equal(c.sync(s), 0);
  same(a, c);
  // with the same number both parts of the conversation stay
  const e = device(); e.b.sync.begin(ann, false);
  const free = server(), f = device(); f.b.sync.begin(ann, false);
  say(e, other, 'one'); say(f, other, 'two'); e.sync(free); f.sync(free); e.sync(free);
  same(e, f); assert.deepEqual(texts(e, other), ['one', 'two']);
  for (const d of [a, c]) {
    assert.deepEqual(texts(d, topic), ['quality 70']);
    assert.deepEqual(texts(d, only), ['a chat more']);
    assert.deepEqual(d.db.all('PRAGMA foreign_key_check'), []);
    assert.equal(d.db.all("SELECT * FROM app_state_info WHERE `key` LIKE 'tutor_chat:%'").length, 2);
    assert.deepEqual(d.db.all('SELECT pronunciationQuality AS q FROM pronunciation_progress').map((r) => r.q), [70]);
    assert.deepEqual(d.b.speak.getEpisode(1).segmentProgress.map((x) => x.recognizedText), ['70']);
    assert.equal(d.b.speak.getEpisode(1).progress.oscarQuality, 70);
  }
});

test('the progress of a device can take the place of the account', () => {
  const s = server(), a = device(), c = device();
  learn(a); a.b.sync.begin(ann, false); a.sync(s);
  c.b.speak.savePhraseProgress(9, pron);
  c.b.sync.begin(ann, true); c.sync(s);
  assert.deepEqual(c.db.all('SELECT phraseId FROM pronunciation_progress').map((r) => r.phraseId), [9]);
  assert.equal(s.count('word_progress_info'), 0);
  a.sync(s);
  same(a, c);
  assert.equal(a.b.journey.getJourney().section.units[0].items[0].state, 'CURRENT');
});

test('a broken connection or program does no harm', () => {
  const s = server(), a = device();
  learn(a); a.b.sync.begin(ann, false);
  // the server saved the rows, but the device did not hear of it
  s.save(0, a.b.sync.changes().changes);
  assert.equal(s.save(a.b.sync.revision(), a.b.sync.changes().changes), null);
  assert.equal(a.sync(s), 0);
  // rows and tables of a newer version, and a row that came twice
  const before = learned(a);
  a.b.sync.apply([{ kind: 'something_new', key: '1', data: { id: 1 } }, { kind: 'constructor', key: '1', data: null },
    { kind: 'words_favorite_info', key: '7', data: { wordId: 7, createdAt: 1, color: 'red' } }, { kind: 'words_favorite_info', key: '7', data: null }], 5);
  assert.deepEqual(learned(a), before);
  assert.equal(a.sync(server()) >= 0, true);
});

test('signing out keeps the progress, and the content of the lessons is never sent', () => {
  const s = server(), a = device();
  learn(a); a.b.sync.begin(ann, false); a.sync(s);
  const before = learned(a);
  a.b.sync.end();
  assert.equal(a.b.sync.account(), null);
  assert.equal(a.b.sync.revision(), 0);
  assert.deepEqual(learned(a), before);
  for (const { kind, data } of s.rows.values()) if (kind === 'journey_unit_item_info') assert.deepEqual(Object.keys(data).sort(), ['itemId', 'started', 'state', 'type']);
  assert.ok(s.rows.size < 200, `${s.rows.size} rows`);
});
