export type Point = [x: number, y: number];

/** The cursor on a drawing's own canvas. `near` goes from 0 (far away) to 1 (on it). */
export interface Pointer {
  x: number;
  y: number;
  near: number;
}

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
}

export type Drawing = (sheet: Sheet) => void;

export const TAU = Math.PI * 2;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const clamp = (n: number) => Math.min(1, Math.max(0, n));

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
