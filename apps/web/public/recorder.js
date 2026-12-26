// Runs on the audio thread: passes the microphone on as Int16, a tenth of a second at a time.
class Recorder extends AudioWorkletProcessor {
  chunk = new Int16Array(1600);
  filled = 0;

  process([[samples] = []]) {
    for (const sample of samples ?? []) {
      this.chunk[this.filled++] = Math.max(-1, Math.min(1, sample)) * 32767;
      if (this.filled < this.chunk.length) continue;
      this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
      this.chunk = new Int16Array(1600);
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor("recorder", Recorder);
