import { desktopBridge, type SpeechNews } from "@nok/client-runtime";
import { toast } from "@nok/ui/components/sonner";
import { loudness, type Microphone, openMicrophone } from "@/lib/microphone";
import { createStore, useStore } from "@/lib/store";

export type DictationPhase = "off" | "starting" | "listening" | "finishing";

const NO_MICROPHONE =
  "Nok can't use the microphone. Allow it in System Settings > Privacy & Security > Microphone.";
/** The last words take well under a second. */
const LAST_WORDS_MS = 8_000;

const store = createStore<{ phase: DictationPhase; level: number }>({ phase: "off", level: 0 });
export const useDictationPhase = () => useStore(store, (s) => s.phase);
export const useDictationLevel = () => useStore(store, (s) => s.level);

/** Only the Mac app can, on macOS 26 or later. */
export const canDictate = () => desktopBridge()?.speech !== undefined;

interface Recording {
  microphone?: Microphone;
  over: Promise<void>;
  end: () => void;
}
let recording: Recording | null = null;

/** Calls back with everything said so far, each time it changes. */
export async function startDictation(onText: (text: string) => void): Promise<void> {
  const speech = desktopBridge()?.speech;
  if (!speech || recording) return;
  let ended = () => {};
  const over = new Promise<void>((done) => {
    ended = done;
  });
  const mine: Recording = {
    over,
    end() {
      if (recording !== mine) return;
      recording = null;
      off();
      mine.microphone?.release();
      store.set({ phase: "off", level: 0 });
      ended();
    },
  };
  const off = speech.onNews((news: SpeechNews) => {
    if (news.kind === "text") onText(news.text);
    if (news.kind === "downloading") toast("Getting your Mac's speech model. It's only once.");
    if (news.kind !== "done") return;
    if (news.error) toast(news.error);
    mine.end();
  });
  recording = mine;
  store.set({ phase: "starting" });
  try {
    await speech.start();
    if (recording !== mine) return speech.cancel();
    const microphone = await openMicrophone((chunk) => {
      if (recording !== mine) return;
      speech.sound(chunk);
      store.set({ level: loudness(chunk) });
    });
    // Stopped while it was starting.
    if (recording !== mine) return microphone.release();
    mine.microphone = microphone;
    store.set({ phase: "listening" });
  } catch {
    if (recording !== mine) return;
    toast(NO_MICROPHONE);
    cancelDictation();
  }
}

/** Stops listening. Resolves once the last words are in. */
export async function finishDictation(): Promise<void> {
  const mine = recording;
  if (!mine) return;
  if (!mine.microphone) return cancelDictation();
  if (store.get().phase === "listening") {
    store.set({ phase: "finishing", level: 0 });
    await mine.microphone.stop();
    desktopBridge()?.speech?.finish();
    setTimeout(() => recording === mine && cancelDictation(), LAST_WORDS_MS);
  }
  return mine.over;
}

export function cancelDictation(): void {
  if (!recording) return;
  desktopBridge()?.speech?.cancel();
  recording.end();
}

let box: (() => void) | null = null;

/** The message box on screen, for the shortcut and ⌘K. */
export function dictateInto(toggle: () => void) {
  box = toggle;
  return () => {
    if (box === toggle) box = null;
  };
}

/** Starts dictating in the message box, or stops. */
export function toggleDictation(): boolean {
  if (!canDictate() || !box) return false;
  box();
  return true;
}

/** False when nothing was being dictated. */
export function stopDictation(): boolean {
  if (!recording) return false;
  void finishDictation();
  return true;
}
