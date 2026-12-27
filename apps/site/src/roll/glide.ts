/** How quickly the page catches up with the wheel, per second. Lower is smoother, higher is closer to the fingers. */
const PULL = 38;

export interface Glide {
  /** Pixels still to go. */
  left: number;
  /** Pixels per second. */
  speed: number;
}

/**
 * Wheel events come at uneven times, so some frames get none and others two. This spreads them out:
 * a spring that never overshoots, and moves the same at any frame rate. Returns the pixels to move now.
 */
export function step(glide: Glide, seconds: number): number {
  const fade = Math.exp(-PULL * seconds);
  const push = (glide.speed - PULL * glide.left) * seconds;
  const left = (glide.left - push) * fade;
  const moved = glide.left - left;
  glide.speed = (glide.speed - PULL * push) * fade;
  glide.left = left;
  if (Math.abs(left) < 0.1 && Math.abs(glide.speed) < 6) {
    glide.left = 0;
    glide.speed = 0;
    return moved + left;
  }
  return moved;
}

/** How much of the way to go in this time, for something that goes `share` of the way in 1/60 s. */
export const portion = (share: number, seconds: number) => 1 - (1 - share) ** (seconds * 60);
