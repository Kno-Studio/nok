/** How dark each character is, 0 to 1. Lines are about twice as tall as characters are wide. */
export type Ink = (col: number, line: number) => number;

export interface Scene {
  /** Lightest to darkest. */
  ramp: string;
  /** Makes each frame, `t` seconds in. */
  start: (cols: number, lines: number) => (t: number) => Ink;
}

/** The same number for the same spot every time, 0 to 1. */
export function hash(a: number, b = 0): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
