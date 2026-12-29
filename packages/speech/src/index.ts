/** Speech for the screens: recognition, voices, pronunciation scores, the tutor. The models run in web workers. */
import { contentVersion } from '@lolaspeak/platform';
import type { EngineHandlers } from './engine.worker.ts';
import { remote } from './rpc.ts';
import { sayTogether } from './sentences.ts';
import type { PronunciationResponse } from './score.ts';
import type { SherpaHandlers } from './sherpa.worker.ts';

export * from './player.ts';
export * from './recorder.ts';
export * from './score.ts';
export * from './mix.ts';
export { expression } from './melody.ts';

const configured = <T extends { configure: (...a: never[]) => unknown }>(worker: Worker) => {
  worker.postMessage({ id: 0, method: 'configure', args: [new URL('/content/', location.href).href, `?v=${contentVersion().version}`] });
  return worker as Worker & { __api?: T };
};
const sherpa = remote<SherpaHandlers>(() => configured(new Worker(new URL('./sherpa.worker.ts', import.meta.url), { type: 'module', name: 'lola-speech' })));
/** Two more voices on a computer with cores and memory to spare: a long answer is heard sooner. Each needs its own copy of the voice model. */
const spare = globalThis.navigator?.hardwareConcurrency >= 8 && ((globalThis.navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 8;
const extraVoices = (spare ? [1, 2] : []).map(() => ({ state: 'off' as 'off' | 'loading' | 'ready', worker: remote<SherpaHandlers>(() => configured(new Worker(new URL('./sherpa.worker.ts', import.meta.url), { type: 'module', name: 'lola-voice' }))) }));
/** After the main engine, so that it is not slower at the start. */
function loadExtraVoices(): void {
  for (const h of extraVoices) if (h.state === 'off') { h.state = 'loading'; h.worker.warmUpVoice().then(() => { h.state = 'ready'; }, (e) => { h.state = 'off'; console.error(e); }); }
}
const newEngine = () => configured(new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module', name: 'lola-engine' }));
const scorer = remote<EngineHandlers>(newEngine);
const tutor = remote<EngineHandlers>(newEngine);

/** The small text and WAV helpers of the Kotlin code. Loaded when they are first used. */
let helpers: Promise<typeof import('@lolaspeak/shared-kt').SpeechText> | undefined;
export const speechText = () => (helpers ??= import('@lolaspeak/shared-kt').then((m) => m.SpeechText));

// ------------------------------------------------------------------ recognition
/** The text of a recording. Empty when nothing was understood. */
export async function transcribe(pcm: Float32Array): Promise<string> {
  if (!pcm.length) return '';
  return sherpa.transcribe((await speechText()).prepareForAsr(pcm, 16_000));
}
export async function toWav(pcm: Float32Array, rate = 16_000): Promise<Uint8Array> {
  const b = (await speechText()).wavEncode(pcm, rate);
  return new Uint8Array(b.buffer as ArrayBuffer, b.byteOffset, b.byteLength);
}

/** Port of Recognizer.matchWords: which words of the phrase were heard. */
export function heardWords(heard: string, phrase: string): boolean[] {
  const words = (s: string) => s.toLowerCase().replaceAll('\u2019', "'").replace(/[^a-z0-9' ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const target = phrase.split(/\s+/).filter(Boolean).map((w) => words(w).join(''));
  const said = words(heard), found = target.map(() => false);
  said.forEach((w, i) => {
    const g = target.findIndex((t, k) => t === w && !found[k]);
    if (g < 0) return;
    if (i === g || (g + 1 < target.length && i + 1 < said.length && target[g + 1] === said[i + 1]) || (g > 0 && i > 0 && target[g - 1] === said[i - 1])) found[g] = true;
  });
  return found;
}

// ------------------------------------------------------------------ voices
export const VOICE_RATE = 22_050;
/** Port of SherpaOnnxSpeech.VoiceMap. */
function speaker(voice: string): number {
  switch (voice.trim().toUpperCase()) {
    case 'MALE': case 'BOB': case 'SAM': return 1;
    case 'ADAM': case 'ELVIS': case 'GABE': return 7;
    case 'CORTNEY': case 'MAE': case 'SASHA_BUBBLY': case 'SASHA_SILKY': return 4;
    default: return 2;
  }
}
/** Port of OfflineAudio.partnerVoice. */
export function partnerVoice(name: string | null | undefined): string {
  switch (name?.trim().toLowerCase()) {
    case 'liz': case 'amy': case 'kate': return 'FEMALE';
    case 'sandra': case 'jessica': return 'CORTNEY';
    case 'brandon': case 'david': return 'ADAM';
    default: return 'MALE';
  }
}
const TTS_CACHE = 'lola-tts-1';
const speaking = new Map<string, Promise<string | null>>();

/** URL of a WAV with `text` spoken, or null for a text without words. Spoken texts are kept, so a repeated one is instant. */
export function voiceUrl(text: string, voice = 'MALE'): Promise<string | null> {
  const sid = speaker(voice), key = `${sid}|${text}`;
  let p = speaking.get(key);
  if (!p) {
    p = (async () => {
      const prepared = (await speechText()).forTts(text);
      if (!prepared.trim()) return null;
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${sid}|${prepared}`)))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const request = new URL(`/tts-cache/${hash}.wav`, location.href).href;
      const cache = await caches.open(TTS_CACHE).catch(() => null); // no Cache Storage (private window): just not kept
      const hit = await cache?.match(request).catch(() => undefined);
      if (hit) return URL.createObjectURL(await hit.blob());
      const samples = await sayTogether(prepared, (s) => sherpa.synthesize(s, sid, 1), extraVoices.filter((h) => h.state === 'ready').map((h) => (s) => h.worker.synthesize(s, sid, 1)));
      if (!samples.length) return null;
      const wav = new Blob([await toWav(samples, VOICE_RATE) as BlobPart], { type: 'audio/wav' });
      await cache?.put(request, new Response(wav)).catch(() => undefined);
      return URL.createObjectURL(wav);
    })();
    speaking.set(key, p);
    p.catch(() => speaking.delete(key));
    if (speaking.size > 200) {
      const [oldest, url] = speaking.entries().next().value!;
      speaking.delete(oldest);
      void url.then((u) => u && URL.revokeObjectURL(u), () => undefined);
    }
  }
  return p;
}

// ------------------------------------------------------------------ pronunciation
export async function scorePronunciation(pcm: Float32Array, transcription: string): Promise<PronunciationResponse> {
  return JSON.parse(await scorer.score(pcm, transcription)) as PronunciationResponse;
}

// ------------------------------------------------------------------ tutor + grammar
export interface GrammarIssue { ruleName: string; original: string; replacement: string; explanation: string }
export interface GrammarCorrection { original: string; corrected: string; natural: string; issues: GrammarIssue[] }
export interface TutorTurn { text: string; state: string; correction: GrammarCorrection | null; ended: boolean }
export interface TutorStore {
  getTutorTables(): Promise<unknown>;
  getTutorVectors(): Promise<Uint8Array | null>;
  saveTutorVectors(modelId: string, data: Uint8Array): Promise<void>;
}
let store: TutorStore | undefined;
/** The tutor's content is in the database. Call it once at the start. */
export function connectTutor(s: TutorStore): void { store = s; }

let loading: Promise<void> | undefined;
function loadTutor(): Promise<void> {
  return (loading ??= (async () => {
    if (await tutor.tutorLoaded()) return;
    if (!store) throw new Error('connectTutor() was not called');
    const [tables, vectors] = await Promise.all([store.getTutorTables(), store.getTutorVectors()]);
    const r = await tutor.loadTutor(JSON.stringify(tables), vectors);
    if (r.vectors) await store.saveTutorVectors('minilm', r.vectors);
  })().finally(() => { loading = undefined; }));
}
const learner = (level: string, correctionFrequency: 'MEDIUM' | 'ALWAYS') => JSON.stringify({ settings: { level, correctionFrequency } });
/** Port of OfflineTutor.cefr. */
export const cefr = (level: string | null | undefined) => (level === 'BEGINNER' ? 'A2' : level === 'ADVANCED' ? 'C1' : 'B1');

/** The partner's next message. `state` is null when the conversation starts. */
export async function tutorTurn(itemId: number, state: string | null, said: string | null, level: string): Promise<TutorTurn> {
  await loadTutor();
  const now = new Date();
  const answer = state === null
    ? await tutor.startScenario(`lola.${itemId}`, { epochDay: Math.floor(now.getTime() / 86_400_000), hourOfDay: now.getHours(), sessionIndexToday: 0, sessionId: `lola-${itemId}-${now.getTime()}` }, learner(level, 'MEDIUM'))
    : await tutor.turn(state, said ?? '', learner(level, 'MEDIUM'));
  return JSON.parse(answer) as TutorTurn;
}

/** Port of GrammarService.recognizeGrammar: the learner's sentence against its correction. A GrammarResult JSON object. */
export async function checkSentence(said: string, target: string | null, withNativeness: boolean, goal: string | null, level: string): Promise<unknown> {
  const text = said.trim();
  if (!text) throw new Error('EMPTY_TEXT');
  if (text.length > 500) throw new Error('TEXT_TOO_LONG');
  let correction: GrammarCorrection | null = null;
  try {
    await loadTutor();
    const json = await tutor.checkGrammar(text, learner(level, 'ALWAYS'));
    correction = json ? JSON.parse(json) as GrammarCorrection : null;
  } catch (e) { console.error('The grammar check failed', e); }
  return JSON.parse((await speechText()).compareCorrection(text, correction?.corrected, correction?.natural, target, withNativeness, goal));
}

// ------------------------------------------------------------------ loading and memory
export const warmUp = {
  speech: () => sherpa.warmUp().then(loadExtraVoices),
  pronunciation: () => scorer.warmUpScorer(),
  tutor: loadTutor,
};
/** Frees the big models when their screen is left. They load again when they are needed. */
export const release = { pronunciation: () => scorer.dispose(), tutor: () => { if (!loading) tutor.dispose(); } };
export const engineThreads = () => scorer.threads();
