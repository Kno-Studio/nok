/**
 * The logo comes in on black and rests until the app is ready. Then it opens onto the app, which
 * covers the screen and shrinks to its window.
 */
export const IN = 1.4;
export const REST = 0.3;
export const OUT = 1.3;
const FILL = 0.25;

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** How large the logo is, `t` seconds in: 0 at rest, 1 when its middle covers the screen. */
export const coming = (t: number) => (1 - clamp(t / IN)) ** 3;
export const leaving = (t: number) => clamp(t / OUT) ** 2.2;

/** How solid the black is as it fills the screen. */
export const filled = (t: number) => clamp(t / FILL);
/** The logo fades in while it's largest, so the screen never flashes white. */
export const strength = (t: number) => 1 - clamp((coming(t) - 0.3) / 0.6);
/**
 * How far the logo has turned from ink into an opening. Some ink stays until it's nearly past the
 * screen: the app can be as black as what's around it, and the logo would vanish.
 */
export const melted = (t: number) => clamp((t / OUT - 0.2) / 0.7);

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const LANDS = 0.9;
const LANDING = 1.1;
export const FADE = 0.2;
export const LANDED = LANDS + LANDING;

/** The app goes from covering the screen to where its window is, starting before the logo is gone. */
export function landing(t: number): number {
  const part = clamp((t - LANDS) / LANDING);
  return part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
}

/** Then its picture fades, with the real window in the same place behind it. */
export const pictured = (t: number) => 1 - clamp((t - LANDED) / FADE);

/** The window's shape, grown until it covers the screen. */
export function covering({ width, height }: Rect, screen: { width: number; height: number }): Rect {
  const grow = Math.max(screen.width / width, screen.height / height);
  const [w, h] = [width * grow, height * grow];
  return { x: (screen.width - w) / 2, y: (screen.height - h) / 2, width: w, height: h };
}
