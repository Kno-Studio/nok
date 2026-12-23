/** How quickly it closes in; at 20 it looks settled after about a third of a second. */
const STIFFNESS = 20;

/**
 * A spring without a bounce, from `from` to `to`, that starts at the speed it's given. Returns
 * the position after `t` seconds.
 */
export function spring(from: number, to: number, speed: number): (t: number) => number {
  const away = from - to;
  // Any faster towards the target and it would shoot past.
  const limit = STIFFNESS * Math.abs(away);
  const start = Math.min(Math.max(speed, -limit), limit);
  return (t) => to + (away + (start + STIFFNESS * away) * t) * Math.exp(-STIFFNESS * t);
}
