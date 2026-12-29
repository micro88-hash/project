/** How expressive a voice sounds, for the "Intonation" of the reward. The scorer has no value for it (its server had one): here it is measured in the recording. */
const RATE = 8000, FRAME = 320, HOP = 80, LOW = 70, HIGH = 400;

/** The height of the voice every 10 ms in semitones, only where there is a voice. */
export function pitches(pcm: Float32Array): number[] {
  const x = new Float32Array(pcm.length >> 1); // 16 -> 8 kHz
  for (let i = 0; i < x.length; i++) x[i] = (pcm[2 * i]! + pcm[2 * i + 1]!) / 2;
  const from = Math.floor(RATE / HIGH), to = Math.ceil(RATE / LOW), power = (at: number) => { let s = 0; for (let i = at; i < at + FRAME; i++) s += x[i]! * x[i]!; return s; };
  let most = 0;
  for (let at = 0; at + FRAME + to < x.length; at += HOP) most = Math.max(most, power(at));
  const out: number[] = [];
  for (let at = 0; at + FRAME + to < x.length; at += HOP) {
    const own = power(at);
    if (own < most * 0.01) continue; // 20 dB under the loudest part
    const fit: number[] = [];
    for (let lag = from; lag <= to; lag++) {
      let sum = 0;
      for (let i = at; i < at + FRAME; i++) sum += x[i]! * x[i + lag]!;
      fit.push(sum / Math.sqrt(own * power(at + lag) || 1));
    }
    const best = Math.max(...fit);
    if (best < 0.6) continue; // a noise, not a voice
    let k = fit.findIndex((v, i) => v >= best * 0.92 && v >= (fit[i - 1] ?? -1) && v >= (fit[i + 1] ?? -1)); // the first of the good ones: not an octave too low
    if (k < 0) k = fit.indexOf(best);
    out.push(12 * Math.log2(RATE / (from + k)));
  }
  return out.map((_, i) => out.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b)[Math.min(2, i)]!).filter((v) => Number.isFinite(v)); // without single wrong values
}
/** 0 (monotone) to 100: from the range between the low and the high parts of the voice. */
export function expression(pcm: Float32Array): number {
  const p = pitches(pcm).sort((a, b) => a - b);
  if (p.length < 20) return 0;
  const range = p[Math.floor(p.length * 0.9)]! - p[Math.floor(p.length * 0.1)]!;
  return Math.max(0, Math.min(100, (range - 2) * 100 / 8));
}
