// A long answer is made by several voice workers at once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sayTogether, sentencesOf } from '../packages/speech/src/sentences.ts';

/** Speaks a text as its character codes, after `ms`. */
const voice = (log, name, ms = 5) => async (s) => { log.push(`${name}: ${s}`); await new Promise((r) => setTimeout(r, ms)); return Float32Array.from(s, (c) => c.charCodeAt(0)); };
const textOf = (sound) => String.fromCharCode(...sound);

test('sentences: short ones stay with their neighbour, nothing is lost', () => {
  assert.deepEqual(sentencesOf('I can see why you like that. A lot of people love burgers. Can you make burgers at home?'), ['I can see why you like that.', 'A lot of people love burgers.', 'Can you make burgers at home?']);
  assert.deepEqual(sentencesOf('Hi! How are you today? Yes.'), ['Hi! How are you today? Yes.']);
  assert.deepEqual(sentencesOf('Nice one! What else can you tell me?'), ['Nice one!', 'What else can you tell me?']);
  assert.deepEqual(sentencesOf("I met Mr. Brown at the station... Really?! Yes, I did it"), ['I met Mr. Brown at the station...', 'Really?!', 'Yes, I did it']);
  assert.deepEqual(sentencesOf('hello'), ['hello']);
  assert.deepEqual(sentencesOf('Please ask Dr. Smith about it. J. K. Brown wrote the book. This is vitamin C. It is good.'), ['Please ask Dr. Smith about it.', 'J. K. Brown wrote the book.', 'This is vitamin C. It is good.']);
  assert.deepEqual(sentencesOf('...'), []);
});

test('the sentences come back in their order, whoever is first', async () => {
  const log = [], text = 'This one is the longest sentence of all of them. The second one. And here is the third one.';
  assert.equal(textOf(await sayTogether(text, voice(log, 'main', 40), [voice(log, 'a', 1), voice(log, 'b', 5)])), text.replace(/\. /g, '.'));
  assert.equal(new Set(log.map((x) => x.split(':')[0])).size, 3); // all three worked
});

test('one sentence, or no helper: the main engine alone gets the whole text', async () => {
  const log = [];
  await sayTogether('Where is the station?', voice(log, 'main'), [voice(log, 'a')]);
  await sayTogether('The first sentence. The second sentence.', voice(log, 'main'), []);
  assert.deepEqual(log, ['main: Where is the station?', 'main: The first sentence. The second sentence.']);
});

test('a helper that breaks does not take a sentence with it', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const text = 'The first sentence is here. The second sentence is a bit longer. The third one.';
  assert.equal(textOf(await sayTogether(text, voice([], 'main'), [async () => { throw new Error('gone'); }])), text.replace(/\. /g, '.'));
  await assert.rejects(sayTogether(text, async () => { throw new Error('main gone'); }, [voice([], 'a')]), /main gone/);
});
