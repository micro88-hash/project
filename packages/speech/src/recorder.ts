/** Records the microphone as 16 kHz mono samples. Port of Recognizer.kt + PcmWavRecorder.kt. */
import workletUrl from './recorder.worklet.js?url';

export const RATE = 16_000;
const MAX_SECONDS = 120;
// the levels of Recognizer.kt, in 16-bit units
const MINIMAL_AMPLITUDE = 1000, MIN_SPEECH_AMPLITUDE = 250, RELATIVE_SPEECH_LEVEL = 0.12, MIN_END_OF_SPEECH_MS = 1800;

export interface RecordingOptions {
  /** Stops by itself after this time. 0 = no limit (but never more than two minutes). */
  maxMs?: number;
  /** Stops by itself after this time of quiet once the learner has spoken. 0 = off; at least 1.8 s. */
  endOfSpeechMs?: number;
  /** Something plays while the learner speaks: the browser takes it out of the recording. */
  overSound?: boolean;
  /** 0..1, ten times a second. */
  onLevel?: (level: number, speaking: boolean) => void;
}
export interface Recording {
  /** The samples, when the recording was stopped by stop(), a limit or the end of speech. Null after cancel(). */
  readonly result: Promise<Float32Array | null>;
  stop(): void;
  cancel(): void;
}

export class MicrophoneError extends Error {
  readonly denied: boolean;
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.denied = cause instanceof DOMException && cause.name === 'NotAllowedError';
  }
}

function resample(x: Float32Array, from: number): Float32Array {
  if (from === RATE) return x;
  const step = from / RATE, out = new Float32Array(Math.floor(x.length / step));
  for (let i = 0; i < out.length; i++) { // the mean of the samples around the position: a simple low-pass
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.min(x.length, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let j = a; j < b; j++) sum += x[j]!;
    out[i] = sum / (b - a);
  }
  return out;
}

export async function startRecording(options: RecordingOptions = {}): Promise<Recording> {
  let stream: MediaStream, ctx: AudioContext, node: AudioWorkletNode;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: options.overSound === true, noiseSuppression: false, autoGainControl: false } });
  } catch (e) { throw new MicrophoneError(e); }
  const connect = async (rate?: number) => {
    ctx = new AudioContext(rate ? { sampleRate: rate } : {});
    await ctx.audioWorklet.addModule(workletUrl);
    node = new AudioWorkletNode(ctx, 'lola-recorder', { numberOfOutputs: 0 });
    ctx.createMediaStreamSource(stream).connect(node);
    await ctx.resume();
  };
  try {
    try { await connect(RATE); } catch { await ctx!.close(); await connect(); } // Firefox: only the rate of the microphone
  } catch (e) { stream.getTracks().forEach((t) => t.stop()); throw new MicrophoneError(e); }

  const chunks: Float32Array[] = [];
  let samples = 0, peak = 0, spoke = false, quietMs = 0, state: 'on' | 'stopping' | 'off' = 'on';
  const endMs = options.endOfSpeechMs ? Math.max(options.endOfSpeechMs, MIN_END_OF_SPEECH_MS) : 0;
  const maxMs = Math.min(options.maxMs || Infinity, MAX_SECONDS * 1000);
  let finish!: (pcm: Float32Array | null) => void;
  const result = new Promise<Float32Array | null>((r) => { finish = r; });
  const close = (pcm: Float32Array | null) => {
    if (state === 'off') return;
    state = 'off';
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
    finish(pcm);
  };
  const stop = () => {
    if (state !== 'on') return;
    state = 'stopping';
    node.port.postMessage('stop'); // the worklet answers with the last samples and then null
    setTimeout(() => close(all()), 500);
  };
  const all = () => {
    const pcm = new Float32Array(samples);
    let at = 0;
    for (const c of chunks) { pcm.set(c, at); at += c.length; }
    return resample(pcm, ctx.sampleRate);
  };
  node!.port.onmessage = (e: MessageEvent<Float32Array | null>) => {
    if (state === 'off') return;
    if (!e.data) { close(all()); return; }
    chunks.push(e.data); samples += e.data.length;
    if (state !== 'on') return;
    let max = 0;
    for (const x of e.data) { const a = Math.abs(x); if (a > max) max = a; }
    const amplitude = max * 32767;
    peak = Math.max(peak, amplitude);
    const speaking = amplitude > Math.max(MIN_SPEECH_AMPLITUDE, Math.min(MINIMAL_AMPLITUDE, peak * RELATIVE_SPEECH_LEVEL));
    if (speaking) { spoke = true; quietMs = 0; } else quietMs += 100;
    options.onLevel?.(Math.min(1, max), speaking);
    if ((endMs && spoke && quietMs >= endMs) || samples / ctx.sampleRate * 1000 >= maxMs) stop();
  };
  stream.getAudioTracks()[0]!.onended = stop; // the microphone was unplugged
  return { result, stop, cancel: () => close(null) };
}
