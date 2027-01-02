export type Point = [x: number, y: number];

/** The cursor on a drawing's own canvas. `near` goes from 0 (far away) to 1 (on it). */
export interface Pointer {
  x: number;
  y: number;
  near: number;
}

/** A click on a drawing, and the seconds since. */
export interface Tap {
  x: number;
  y: number;
  age: number;
}
export const TAP_LASTS = 1.8;

/** What a drawing is given: a canvas, its size, the time in seconds, the two colours and the cursor. */
export interface Sheet {
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
  t: number;
  ink: string;
  paper: string;
  /** Light ink on dark paper. */
  dark: boolean;
  pointer: Pointer;
  taps?: Tap[];
}

export type Drawing = (sheet: Sheet) => void;

export const TAU = Math.PI * 2;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** How far a splash pushes the point at `x`, `y`: outwards, as its ring passes. */
export function splash(taps: Tap[], x: number, y: number): Point {
  let [moveX, moveY] = [0, 0];
  for (const tap of taps) {
    if (tap.age < 0) continue;
    const [dx, dy] = [x - tap.x, y - tap.y];
    const away = Math.hypot(dx, dy) || 1;
    const ring = Math.exp(-(((away - tap.age * 260) / 34) ** 2));
    const push = 16 * ring * clamp(1 - tap.age / TAP_LASTS);
    moveX += (dx / away) * push;
    moveY += (dy / away) * push;
  }
  return [moveX, moveY];
}

export function trace(g: CanvasRenderingContext2D, points: Point[], close = false) {
  g.beginPath();
  points.forEach(([x, y], i) => {
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  });
  if (close) g.closePath();
}

/** Filled with paper, so nearer shapes hide the ones behind. */
export function cutout({ g, paper }: Sheet, points: Point[], width: number) {
  trace(g, points, true);
  g.fillStyle = paper;
  g.fill();
  g.lineWidth = width;
  g.stroke();
}
