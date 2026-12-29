/** Review: the learner's voice in the episode's soundtrack. Port of the FFmpeg mix (amix) of ReviewInteractor. */
export interface MixPart { /** A WAV file. */ wav: ArrayBuffer; /** Seconds. */ at: number }

const RATE = 44_100;
/** A WAV with the soundtrack, which is without the native speaker's voice, and the recordings at their times. `onProgress` gets the part that is done. */
export async function mixVoice(soundtrackUrl: string, parts: MixPart[], onProgress: (part: number) => void = () => {}): Promise<Blob> {
  const decoder = new OfflineAudioContext(1, 1, RATE);
  const r = await fetch(soundtrackUrl);
  onProgress(0.25);
  if (!r.ok) throw new Error(`The soundtrack could not be loaded (HTTP ${r.status})`);
  const [track, ...voices] = await Promise.all([r.arrayBuffer().then((b) => decoder.decodeAudioData(b)), ...parts.map((p) => decoder.decodeAudioData(p.wav.slice(0)))]);
  onProgress(0.5);
  const ctx = new OfflineAudioContext(1, track.length, RATE);
  const add = (buffer: AudioBuffer, at: number) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(ctx.destination); s.start(at); };
  add(track, 0);
  parts.forEach((p, i) => add(voices[i]!, p.at));
  const sound = (await ctx.startRendering()).getChannelData(0);
  onProgress(0.75);
  await new Promise((r) => { setTimeout(r); }); // the page can show it
  return wavFile(sound, RATE);
}

let heard: { url: string; sound: Promise<AudioBuffer> } | null = null;
/** How loud a part of a sound is, in so many pieces from 0 to 1. The last file stays in memory (at 8 kHz) for its next parts. */
export async function loudness(url: string, from: number, to: number, pieces: number): Promise<number[]> {
  if (heard?.url !== url) heard = { url, sound: fetch(url).then((r) => r.arrayBuffer()).then((b) => new OfflineAudioContext(1, 1, 8000).decodeAudioData(b)) };
  const last = heard, sound = await last.sound.catch((e: unknown) => { if (heard === last) heard = null; throw e; });
  const x = sound.getChannelData(0), at = Math.floor(from * sound.sampleRate), size = Math.max(1, Math.floor((Math.min(to, sound.duration) - from) * sound.sampleRate / pieces));
  const out = Array.from({ length: pieces }, (_, i) => { let sum = 0; for (let j = at + i * size; j < at + (i + 1) * size; j++) sum += (x[j] ?? 0) ** 2; return Math.sqrt(sum / size); });
  const most = Math.max(...out, 1e-4);
  return out.map((v) => v / most);
}

/** Minutes of sound: written here directly, without the copies of the Kotlin encoder. */
function wavFile(x: Float32Array, rate: number): Blob {
  const pcm = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) pcm[i] = Math.max(-1, Math.min(1, x[i]!)) * 32767;
  const h = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => { for (let i = 0; i < 4; i++) h.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); h.setUint32(4, 36 + pcm.byteLength, true); text(8, 'WAVE'); text(12, 'fmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); text(36, 'data'); h.setUint32(40, pcm.byteLength, true);
  return new Blob([h.buffer as ArrayBuffer, pcm], { type: 'audio/wav' });
}

/**
 * Makes speech faster without changing its pitch (a small WSOLA). Recordings over the slowed-down soundtrack are saved
 * at the normal speed, so that they fit into it.
 */
export function speedUp(x: Float32Array, factor: number, rate = 16_000): Float32Array {
  const size = Math.round(rate * 0.03), hop = size >> 1, search = Math.round(rate * 0.008);
  if (factor === 1 || x.length < size * 3) return x;
  const n = Math.floor((x.length / factor - size) / hop), out = new Float32Array((n + 1) * hop + size);
  const fade = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  let from = 0;
  for (let k = 0; k <= n; k++) {
    if (k > 0) {
      const natural = from + hop, wanted = Math.round(k * hop * factor); // the piece that sounds most like a continuation
      let best = -Infinity; from = wanted;
      for (let c = Math.max(0, wanted - search); c <= wanted + search; c += 2) {
        let sum = 0;
        for (let i = 0; i < hop; i += 4) sum += (x[natural + i] ?? 0) * (x[c + i] ?? 0);
        if (sum > best) { best = sum; from = c; }
      }
    }
    for (let i = 0; i < size; i++) out[k * hop + i]! += (x[from + i] ?? 0) * (k === 0 && i < hop ? 1 : fade[i]!);
  }
  return out;
}
