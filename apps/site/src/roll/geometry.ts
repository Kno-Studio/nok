/**
 * The page as curved paper: the middle of the window stays put, its top and bottom bend away from you.
 * All lengths are pixels, measured from the window's middle.
 */
const RADIUS = 1.45;
const DEPTH = 1.15;
const MAX_ANGLE = 0.95;

export interface Point {
  y: number;
  z: number;
}

/** Where a line `v` down the page sits in space. `strength` goes from 0 (flat) to 1. */
export function roll(v: number, windowHeight: number, strength = 1): Point {
  if (strength <= 0) return { y: v, z: 0 };
  const radius = (RADIUS * windowHeight) / strength;
  const line = bend(Math.abs(v), radius);
  return { y: Math.sign(v) * line.y, z: -line.z };
}

function bend(past: number, radius: number): Point {
  const angle = Math.min(past / radius, MAX_ANGLE);
  const rest = past - angle * radius;
  return {
    y: radius * Math.sin(angle) + rest * Math.cos(angle),
    z: radius * (1 - Math.cos(angle)) + rest * Math.sin(angle),
  };
}

/** The transform for a block whose top is at `top` and whose left edge is `left` from the middle. */
export function blockTransform(
  { top, left, height }: { top: number; left: number; height: number },
  windowHeight: number,
  strength: number,
): string {
  const a = roll(top, windowHeight, strength);
  const b = roll(top + height, windowHeight, strength);
  const [dy, dz] = [b.y - a.y, b.z - a.z];
  const angle = Math.atan2(dz, dy);
  const px = (n: number) => `${n.toFixed(2)}px`;
  return [
    `translate(${px(-left)}, ${px(-top)})`,
    `perspective(${px(DEPTH * windowHeight)})`,
    `translate3d(${px(left)}, ${px(a.y)}, ${px(a.z)})`,
    `rotateX(${angle.toFixed(4)}rad)`,
    `scaleY(${(Math.hypot(dy, dz) / height).toFixed(4)})`,
  ].join(" ");
}
