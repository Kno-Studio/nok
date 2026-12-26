const RATE = 16_000;
/** People press stop on their last word, so it keeps listening for a moment. */
const TAIL_MS = 300;

/** How loud a chunk is, 0 to 1, on a scale where normal speech fills most of it. */
export function loudness(chunk: ArrayBuffer): number {
  const samples = new Int16Array(chunk);
  let sum = 0;
  for (const s of samples) sum += (s / 32768) ** 2;
  return Math.min(1, Math.sqrt(sum / Math.max(1, samples.length)) * 6);
}

export interface Microphone {
  /** Resolves once the last sound was passed on. */
  stop: () => Promise<void>;
  /** Lets go of it at once. */
  release: () => void;
}

export async function openMicrophone(onSound: (chunk: ArrayBuffer) => void): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, noiseSuppression: true, autoGainControl: true },
  });
  const context = new AudioContext({ sampleRate: RATE });
  const release = () => {
    for (const track of stream.getTracks()) track.stop();
    if (context.state !== "closed") void context.close();
  };
  try {
    await context.audioWorklet.addModule("/recorder.js");
    const recorder = new AudioWorkletNode(context, "recorder", { numberOfOutputs: 0 });
    recorder.port.onmessage = (e: MessageEvent<ArrayBuffer>) => onSound(e.data);
    context.createMediaStreamSource(stream).connect(recorder);
  } catch (err) {
    release();
    throw err;
  }
  return {
    release,
    stop: async () => {
      await new Promise((done) => setTimeout(done, TAIL_MS));
      release();
    },
  };
}
