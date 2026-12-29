/**
 * The tutor must answer like the Android app: parity/tutor.json holds scripted conversations with the replies of the
 * JVM build (written by shared/src/jvmTest/…/TutorParityTest.kt from the same database).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { LocalBackend } from '../packages/data/src/backend/index.ts';
import { openCopy } from './nodeDb.mjs';
import { tutorEngine } from './engines.mjs';

const { talks, grammar } = JSON.parse(readFileSync(new URL('./parity/tutor.json', import.meta.url), 'utf8'));
let engine;
before(async () => { ({ engine } = await tutorEngine(new LocalBackend(openCopy()))); });
after(() => engine.close());

const reply = (t) => ({
  text: t.text, corrected: t.correction?.corrected ?? null, natural: t.correction?.natural ?? null,
  rules: (t.correction?.issues ?? []).map((i) => i.ruleId), ended: t.ended,
});

for (const talk of talks) {
  test(`conversation ${talk.scenario} at ${talk.settings.level} matches the Android build`, async () => {
    const context = JSON.stringify({ settings: talk.settings, userName: 'Mia' });
    let turn = JSON.parse(await engine.start(JSON.stringify({
      topics: [engine.scenarioTopic(talk.scenario)], epochDay: 20800, hourOfDay: 10, sessionIndexToday: 0, userSeed: 7, sessionId: 'parity', scenarioId: talk.scenario,
    }), context));
    const replies = [reply(turn)];
    for (const say of talk.say) { turn = JSON.parse(await engine.turn(turn.state, say, context)); replies.push(reply(turn)); }
    assert.deepEqual(replies, talk.expected);
  });
}

test('grammar checks match the Android build', async () => {
  const context = JSON.stringify({ settings: {} });
  const got = [];
  for (const { text } of grammar) got.push({ text, corrected: JSON.parse(await engine.checkGrammar(text, context) ?? 'null')?.corrected ?? null });
  assert.deepEqual(got, grammar);
});
