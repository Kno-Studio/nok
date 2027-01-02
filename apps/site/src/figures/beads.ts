import { clamp, type Sheet, smooth, splash } from "./canvas.ts";

/** Drawn from the back to the front, each layer darker than the one before. */
const LAYERS = 7;

/** How many numbers are kept for each bead. */
const STRIDE = 6;

/** Where a bead sits, how near the front it is, and how far it has come off its line. */
export type Spot = [x: number, y: number, front: number, loose: number];

export interface Beads {
  lines: number;
  each: number;
  /** Whether a line's last bead joins its first. */
  closed: boolean;
  spots: Float32Array;
}

/** The same number between 0 and 1 for the same `n`, every time. */
export const luck = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

export const beads = (lines: number, each: number, closed = false): Beads => ({
  lines,
  each,
  closed,
  spots: new Float32Array(lines * each * STRIDE),
});

interface Look {
  /** How far around the cursor the lines are woven into a net. */
  reach: number;
  /** A loose thread longer than this breaks. */
  longest: number;
  /** Above 1 for large drawings, so beads keep their weight. */
  weight?: number;
}

/** Draws beads on fine threads. `place` also names each bead, so its luck stays with it. */
export function string(
  { g, t, ink, paper, dark, pointer, taps = [] }: Sheet,
  { lines, each, closed, spots }: Beads,
  { reach, longest, weight = 1 }: Look,
  place: (line: number, bead: number) => [...Spot, chance: number],
) {
  for (let line = 0; line < lines; line++) {
    for (let bead = 0; bead < each; bead++) {
      const [stillX, stillY, front, loose, chance] = place(line, bead);
      const [moveX, moveY] = taps.length ? splash(taps, stillX, stillY) : [0, 0];
      const [x, y] = [stillX + moveX, stillY + moveY];
      const away = Math.hypot(x - pointer.x, y - pointer.y) / reach;
      const lit = pointer.near * smooth(clamp(1.25 - away));
      const spot = [x, y, clamp(front + lit * 0.15), clamp(loose), chance, lit];
      spots.set(spot, (line * each + bead) * STRIDE);
    }
  }

  const threads = Array.from({ length: LAYERS }, () => new Path2D());
  const dots = Array.from({ length: LAYERS }, () => new Path2D());
  const at = (i: number) => spots[i] as number;
  const layer = (n: number) => Math.floor(n * (LAYERS - 0.01));
  for (let line = 0; line < lines; line++) {
    for (let bead = 0; bead < each; bead++) {
      const i = (line * each + bead) * STRIDE;
      const [x, y, front, loose] = [at(i), at(i + 1), at(i + 2), at(i + 3)];
      if (closed || bead < each - 1) {
        const next = (line * each + ((bead + 1) % each)) * STRIDE;
        const [toX, toY] = [at(next), at(next + 1)];
        const hold = 1 - Math.max(loose, at(next + 3));
        if (hold > 0.2 && (hold > 0.95 || Math.hypot(toX - x, toY - y) < longest)) {
          const thread = threads[layer(front * hold)] as Path2D;
          thread.moveTo(x, y);
          thread.lineTo(toX, toY);
        }
      }
      const lit = at(i + 5);
      if (lit > 0.05 && line < lines - 1) {
        const across = i + each * STRIDE;
        const [toX, toY] = [at(across), at(across + 1)];
        if (Math.hypot(toX - x, toY - y) < longest) {
          const thread = threads[layer(front * lit)] as Path2D;
          thread.moveTo(x, y);
          thread.lineTo(toX, toY);
        }
      }
      const away = Math.hypot(x - pointer.x, y - pointer.y) / reach;
      const ripple = lit * (0.5 + 0.5 * Math.sin(away * 9 - t * 3.5)) ** 2 * 0.9;
      const big = at(i + 4) > 0.93 ? (dark ? 0.6 : 1.3) * front : 0;
      const size = (0.5 + front * 0.7 + loose * 0.5 + big + ripple) * weight;
      (dots[layer(front)] as Path2D).rect(x - size / 2, y - size / 2, size, size);
    }
  }

  // See-through light ink adds up to bright patches where lines cross, so dark mode mixes solid greys.
  const shade = (amount: number) => {
    if (!dark) g.globalAlpha = amount;
    return dark ? `color-mix(in oklab, ${ink} ${amount * 100}%, ${paper})` : ink;
  };
  for (let n = 0; n < LAYERS; n++) {
    const front = (n + 1) / LAYERS;
    g.strokeStyle = shade(dark ? 0.24 + 0.36 * front : 0.08 + 0.72 * front ** 1.8);
    g.lineWidth = (0.4 + 0.5 * front) * weight;
    g.stroke(threads[n] as Path2D);
    g.fillStyle = shade(dark ? 0.6 + 0.3 * front : 0.2 + 0.8 * front ** 1.4);
    g.fill(dots[n] as Path2D);
  }
  g.strokeStyle = ink;
  g.globalAlpha = 1;
}

/** Neighbours share a current, so beads leave as a stream and not as dust. */
export function stream(x: number, y: number, z: number, t: number, chance: number) {
  const way = 3 * Math.sin(y * 2.1 + t * 0.3) + 2 * Math.cos(x * 1.9 - z * 1.6) + chance * 0.75;
  const far = 0.1 + 0.42 * chance ** 3;
  return [Math.cos(way) * far, Math.sin(way * 0.8) * far * 0.8, Math.sin(way) * far] as const;
}
