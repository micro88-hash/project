// Sends the microphone samples to the page in blocks of 1600 (0.1 s at 16 kHz).
class Recorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(Math.round(sampleRate / 10)); this.n = 0; this.done = false;
    this.port.onmessage = () => { this.port.postMessage(this.block.slice(0, this.n)); this.port.postMessage(null); this.done = true; };
  }
  process(inputs) {
    if (this.done) return false;
    const input = inputs[0][0];
    if (input) for (let i = 0; i < input.length; i++) {
      this.block[this.n++] = input[i];
      if (this.n === this.block.length) { this.port.postMessage(this.block.slice()); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('lola-recorder', Recorder);
