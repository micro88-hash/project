// Calculations and texts of the pages (apps/web) that need no browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCopy } from './nodeDb.mjs';
import { t } from '../apps/web/src/i18n.ts';
import { appLevel, cefrOf, grammarLevel, vocabularySize } from '../apps/web/src/levels.ts';
import { DEFAULT_TIME, planReminders } from '../apps/web/src/reminderPlan.ts';
import { cleaned, partsOf } from '../apps/web/src/sounds.ts';
import { LocalBackend } from '../packages/data/src/backend/index.ts';
import { expression } from '../packages/speech/src/melody.ts';
import { processScore } from '../packages/speech/src/score.ts';

test('the vocabulary size counts the six hardest known words', () => {
  const size = (advanced, intermediate, beginner) => vocabularySize([advanced, intermediate, beginner])?.[0] ?? null;
  assert.deepEqual([size(0, 0, 1), size(0, 0, 2), size(0, 0, 4), size(0, 1, 1), size(0, 2, 8), size(0, 4, 0), size(1, 1, 0), size(2, 0, 0), size(4, 9, 9), size(8, 8, 8)], [null, 500, 1500, 1500, 2500, 3500, 3500, 4000, 5000, 6000]);
});
test('the level check needs half of the questions of a level and of all levels below', () => {
  const questions = ['A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'B2', 'B2'].map((cefr, i) => ({ id: i + 1, cefr })), level = (...right) => cefrOf(questions, new Set(right));
  assert.deepEqual([level(), level(1), level(1, 3), level(1, 5, 6, 7, 8), level(1, 3, 5), level(1, 3, 5, 7), level(1, 3, 5, 7, 8), level(1, 2, 3, 4, 5, 6, 7, 8, 9)], ['A1', 'A1', 'A2', 'A1', 'B1', 'B1', 'B2', 'C1']);
  assert.deepEqual(['A1', 'A2', 'B1', 'B2', 'C1'].map(appLevel), ['BEGINNER', 'BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'ADVANCED']);
  assert.deepEqual([0, 4, 5, 7, 8, 11].map((n) => grammarLevel(n)[0]), ['A1', 'A1', 'A2', 'B1', 'B2', 'C1']);
});

test('reminders: every day for a week, then ever more seldom, always at the chosen hour', () => {
  const now = new Date(2027, 2, 20, 12, 0), plan = planReminders('08:30', now), days = plan.map((x) => Math.round((x.at - new Date(2027, 2, 20, 8, 30)) / 86_400_000));
  assert.deepEqual(days, [1, 2, 3, 4, 5, 6, 7, 8, 20, 40, 60, 80, 120, 200, 300, 400], 'today at 08:30 is over');
  for (const x of plan) { const at = new Date(x.at); assert.deepEqual([at.getHours(), at.getMinutes()], [8, 30]); assert.ok(x.title && x.text && !x.title.startsWith('notifications.')); }
  assert.equal(planReminders(DEFAULT_TIME, now).length, 17);
});

test('texts with one and with two numbers', () => {
  assert.equal(t('common.plural.days', 1), '1 day');
  assert.equal(t('common.plural.days', 5), '5 days');
  assert.equal(t('episode.reward.oscar.success.higlighted', 1, 5), '1/5 episodes', 'the second number decides');
});

test('a phrase is taken apart into its words and sounds, colored by the score', () => {
  const b = new LocalBackend(openCopy()), elements = b.speak.getTranscriptionElements(), transcription = cleaned('ˈtʃɪl.drən laɪk ˈtʃɑːk.lət');
  assert.equal(transcription, 'tʃɪl.drən laɪk tʃɑːk.lət');
  const signs = transcription.replaceAll('.', ''), at = signs.indexOf('laɪk') + 1; // the scorer leaves out the dots between the syllables
  const good = Array.from(signs, (_, i) => (i === at || i === at + 1 ? 0 : 1));
  const parts = partsOf('Children like chocolate!', processScore(transcription, 50, good), elements);
  assert.deepEqual(parts.map((p) => p.word), ['Children', 'like', 'chocolate']);
  assert.deepEqual(parts.map((p) => p.sounds.map((s) => s.symb).join(' ')), ['tʃ ɪ l d r ə n', 'l aɪ k', 'tʃ ɑː k l ə t']);
  assert.deepEqual(parts[1].sounds.map((s) => s.color), ['good', 'bad', 'good']);
  assert.ok(parts.flatMap((p) => p.sounds).every((s) => s.example), 'every sound has an example word');
  // every phrase of the packs: no sound without a sign, and the pieces are where they say they are
  for (const { id } of b.speak.getPhrasePacks().packs) for (const { info } of b.speak.getPhrasesByPack(id).phrases) {
    const text = cleaned(info.transcription), all = partsOf(info.text, processScore(text, 50, Array.from(text, () => 1)), elements);
    assert.ok(all.length && all.every((p) => p.sounds.length && p.sounds.every((s) => text.slice(s.start, s.end) === s.symb)), info.text);
  }
});

test('the melody of a voice: flat is 0, lively is much more', () => {
  const voice = (pitch) => { let phase = 0; return Float32Array.from({ length: 32_000 }, (_, i) => { phase += pitch(i / 16_000) / 16_000; return [1, 2, 3, 4].reduce((sum, k) => sum + Math.sin(2 * Math.PI * k * phase) / k, 0) * 0.2; }); };
  assert.equal(expression(voice(() => 120)), 0);
  assert.ok(expression(voice((s) => 150 + 70 * Math.sin(2 * Math.PI * s))) > 80);
  assert.equal(expression(new Float32Array(16_000)), 0, 'silence');
});
