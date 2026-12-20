import { useEffect, useRef } from "react";

export const SOUND_KEY = "nok.sound";

export const soundOn = () => localStorage.getItem(SOUND_KEY) !== "off";

function chime() {
  const ctx = new AudioContext();
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
  for (const [freq, at] of [
    [880, 0],
    [1320, 0.12],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.frequency.value = freq;
    osc.connect(gain);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + 0.5);
  }
  setTimeout(() => void ctx.close(), 800);
}

// Tab title counts threads waiting on you; a chime plays when a new one starts waiting
// while the tab is in the background.
export function useAttention(waiting: number) {
  const last = useRef(waiting);
  useEffect(() => {
    document.title = waiting > 0 ? `(${waiting}) Nok` : "Nok";
    if (waiting > last.current && document.hidden && soundOn()) {
      try {
        chime();
      } catch {}
    }
    last.current = waiting;
  }, [waiting]);
}
