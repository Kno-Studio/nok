import { MARK } from "@nok/tokens";

/** How dark each character is, 0 to 1. Lines are about twice as tall as characters are wide. */
type Ink = (col: number, line: number) => number;

export interface Scene {
  /** Lightest to darkest. */
  ramp: string;
  /** Makes each frame, `t` seconds in. */
  start: (cols: number, lines: number) => (t: number) => Ink;
}

/** The same number for the same spot every time, 0 to 1. */
function hash(a: number, b = 0): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Contour lines over slow hills. */
const tide: Scene = {
  ramp: ".:-=+*",
  start: () => (t) => (col, line) => {
    const x = col * 0.045;
    const y = line * 0.1;
    const height =
      Math.sin(x + t * 0.16) +
      Math.sin(y * 1.3 - t * 0.12 + Math.sin(x * 0.6)) +
      Math.sin((x + y) * 0.7 + t * 0.09);
    const band = height * 1.6 - Math.floor(height * 1.6);
    return Math.max(0, 1 - Math.abs(band - 0.5) * 3.4);
  },
};

const rain: Scene = {
  ramp: ".:|",
  start: (_, lines) => (t) => (col, line) => {
    if (hash(col) > 0.45) return 0;
    const span = lines + 16;
    const head = (hash(col, 1) * span + t * (7 + hash(col, 2) * 9)) % span;
    const behind = head - line;
    return behind < 0 || behind > 6 ? 0 : 1 - behind / 7;
  },
};

const stars: Scene = {
  ramp: ".+*",
  start: (cols, lines) => (t) => {
    const nth = Math.floor(t / 9);
    const gone = t - nth * 9;
    const fromCol = hash(nth, 3) * cols;
    const fromLine = hash(nth, 4) * lines * 0.3;
    return (col, line) => {
      const along = (col - fromCol) / 2;
      const behind = gone * 40 - along;
      if (Math.round(fromLine + along * 0.5) === line && along > 0 && behind > 0 && behind < 9) {
        return 1 - behind / 9;
      }
      if (hash(col, line) > 0.03) return 0;
      return 0.55 + 0.45 * Math.sin(t * (0.4 + hash(line, col)) + col);
    };
  },
};

/** Conway's Game of Life. It starts over when it has run for a while. */
const life: Scene = {
  ramp: ".o",
  start: (cols, lines) => {
    const STEPS = 400;
    let cells = new Uint8Array(cols * lines);
    let step = -1;
    const seed = (n: number) => {
      cells = cells.map((_, i) => (hash(i, n) < 0.16 ? 1 : 0));
    };
    const next = () => {
      const at = (c: number, l: number) =>
        cells[((l + lines) % lines) * cols + ((c + cols) % cols)] as number;
      cells = cells.map((alive, i) => {
        const c = i % cols;
        const l = Math.floor(i / cols);
        const near =
          at(c - 1, l - 1) +
          at(c, l - 1) +
          at(c + 1, l - 1) +
          at(c - 1, l) +
          at(c + 1, l) +
          at(c - 1, l + 1) +
          at(c, l + 1) +
          at(c + 1, l + 1);
        return near === 3 || (alive && near === 2) ? 1 : 0;
      });
    };
    return (t) => {
      const due = Math.floor(t * 5);
      if (step === -1 || due - step > 20) {
        step = due;
        seed(due);
      }
      while (step < due) {
        step++;
        if (step % STEPS === 0) seed(step);
        else next();
      }
      return (col, line) => cells[line * cols + col] ?? 0;
    };
  },
};

/** The logo, large, with the tide running through it. */
const mark: Scene = {
  ramp: ".:-=+*#",
  start: (cols, lines) => {
    const shape = new Path2D(MARK);
    const context = document.createElement("canvas").getContext("2d");
    const size = Math.min(cols * 0.9, lines * 2 * 0.9);
    const inside = new Uint8Array(cols * lines);
    for (let i = 0; i < inside.length; i++) {
      const x = ((i % cols) - cols / 2) / size;
      const y = ((Math.floor(i / cols) - lines / 2) * 2) / size;
      inside[i] = context?.isPointInPath(shape, 60 + x * 80, 60 + y * 80) ? 1 : 0;
    }
    const waves = tide.start(cols, lines);
    return (t) => {
      const wave = waves(t * 4);
      return (col, line) => (inside[line * cols + col] ? 0.35 + wave(col, line) * 0.65 : 0);
    };
  },
};

export const SCENES = { tide, rain, stars, life, mark };
export type SceneName = keyof typeof SCENES;

export interface Ripple {
  col: number;
  line: number;
  /** When it started, in seconds. */
  at: number;
}
export const RIPPLE_SECONDS = 2.4;

/** What a click adds: a ring that grows and fades. */
export function rippleInk({ col, line, at }: Ripple, t: number): Ink {
  const age = t - at;
  const fade = 1 - age / RIPPLE_SECONDS;
  return (c, l) => {
    if (age < 0 || fade <= 0) return 0;
    const off = Math.abs(Math.hypot(c - col, (l - line) * 2) - age * 26);
    return Math.max(0, 1 - off / 3) * fade;
  };
}

/** How many strengths of ink a frame is drawn in. */
export const SHADES = 3;

/** One frame as text, split by strength so each can be drawn in its own. */
export function frameLines(ink: Ink, ramp: string, cols: number, lines: number): string[][] {
  const shades = Array.from({ length: SHADES }, () => [] as string[]);
  for (let line = 0; line < lines; line++) {
    const rows = shades.map(() => "");
    for (let col = 0; col < cols; col++) {
      const dark = Math.min(1, ink(col, line));
      const shade = dark <= 0.04 ? -1 : Math.min(SHADES - 1, Math.floor(dark * SHADES));
      const char = ramp[Math.min(ramp.length - 1, Math.floor(dark * ramp.length))] ?? " ";
      for (let s = 0; s < SHADES; s++) rows[s] += s === shade ? char : " ";
    }
    for (let s = 0; s < SHADES; s++) shades[s]?.push(rows[s] as string);
  }
  return shades;
}
