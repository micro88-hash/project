import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LocalBackend } from '../packages/data/src/backend/index.ts';
import { openCopy } from './nodeDb.mjs';
import { tutorEngine } from './engines.mjs';

test('the tutor starts a scenario, answers and corrects', async () => {
  const backend = new LocalBackend(openCopy());
  let t = Date.now();
  const { engine, info } = await tutorEngine(backend);
  console.log(info, `init ${Date.now() - t} ms`);
  assert.equal(info.computedVectors, 0, 'the content pack brings all sentence vectors');
  const context = JSON.stringify({ settings: { level: 'B1', correctionFrequency: 'MEDIUM' } });
  const program = backend.speak.getFreeSpeakingByTopics();
  const id = `lola.${program[0].topics[0].info.id}`;
  assert.ok(engine.hasScenario(id), id);
  const params = { topics: [engine.scenarioTopic(id)], epochDay: 20800, hourOfDay: 10, sessionIndexToday: 0, sessionId: 'lola-test', scenarioId: id };
  let turn = JSON.parse(await engine.start(JSON.stringify(params), context));
  console.log('TUTOR', turn.text); assert.ok(turn.text.length > 5);
  for (const say of ['Hello! I am very happy to talk with you today.', 'Yesterday I go to the cinema with my friend.', 'I like it because it was funny.']) {
    t = Date.now();
    turn = JSON.parse(await engine.turn(turn.state, say, context));
    console.log('YOU  ', say, '\nTUTOR', turn.text, turn.correction ?? '', `${Date.now() - t} ms`);
    assert.ok(turn.text.length > 1);
  }
  const fixed = JSON.parse(await engine.checkGrammar('She go to school every day.', context));
  assert.match(fixed.corrected, /She goes to school every day/);
  assert.equal(await engine.checkGrammar('She goes to school every day.', context), null);
  engine.close();
});
