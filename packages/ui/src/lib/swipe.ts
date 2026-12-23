/** Without `fingers`, wheel events further apart than this belong to different swipes. */
export const SWIPE_GAP = 120;
/** Movement before we know whether a swipe goes sideways or scrolls the page. */
const SLOP = 4;
/** Only the last moments before letting go count as its speed, so a pause means none. */
const RECENT = 40;
/** Pages per second that turn the page however short the swipe was. */
const FLICK = 0.6;
/** How far the pages give when pulled past the first or last one, in pages. */
const GIVE = 0.3;
const PULL = 0.55;
/** Pixels in one event that can only be a flick, for guessing when fingers lift. */
const FAST = 16;

/** Whether fingers are on the trackpad. Only the desktop app on a Mac can tell. */
export type Fingers = "down" | "up" | null;

export interface Swipe {
  began: number;
  at: number;
  /** The page it started from, and where the fingers have taken it, in pages. */
  base: number;
  position: number;
  /** All it has moved sideways, in pages. */
  travel: number;
  recent: { at: number; by: number }[];
  moved: { x: number; y: number };
  sideways: boolean | null;
  /** Fingers have let go; what still arrives is the trackpad's momentum. */
  spent: boolean;
  /** For guessing that: the fastest it was, its direction, and its slowest momentum since. */
  peak: number;
  way: number;
  low: number;
}

export interface SwipeInput {
  dx: number;
  dy: number;
  at: number;
  /** One page's width in pixels. */
  width: number;
  fingers: Fingers;
  /** Where the pages are now, and the page they rest on or are springing to. */
  position: number;
  rest: number;
}

const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high);

export function beginSwipe(at: number, position: number, rest: number): Swipe {
  return {
    began: at,
    at,
    base: rest,
    position,
    travel: 0,
    recent: [],
    moved: { x: 0, y: 0 },
    sideways: null,
    spent: false,
    peak: 0,
    way: 0,
    low: 0,
  };
}

/** Momentum only fades and never turns back, so this has to be fingers again. */
const isNewPush = ({ way, low }: Swipe, dx: number) =>
  Math.sign(dx) === -way || Math.abs(dx) > low * 1.5 + FAST / 2;

function continues(s: Swipe, { dx, at, fingers }: SwipeInput): boolean {
  if (fingers) return true;
  return at - s.at < SWIPE_GAP && !(s.spent && isNewPush(s, dx));
}

/** What an undecided swipe keeps: how far it has moved, and which way it's going. */
const held = (s: Swipe | null) => s && { moved: s.moved, sideways: s.sideways };

/** The next state of a swipe. With `fingers` unknown, slowing down after a flick is letting go. */
export function swipe(before: Swipe | null, input: SwipeInput): Swipe {
  const { dx, dy, at, width, fingers } = input;
  const going = before && continues(before, input) ? before : null;
  // Until it goes sideways the pages may still be springing, so it starts from where they are.
  const s =
    going?.spent || going?.sideways
      ? going
      : { ...beginSwipe(at, input.position, input.rest), ...held(going) };
  const speed = Math.abs(dx);
  if (s.spent) return { ...s, at, low: Math.min(s.low, speed || s.low) };

  const moved = { x: s.moved.x + dx, y: s.moved.y + dy };
  const [x, y] = [Math.abs(moved.x), Math.abs(moved.y)];
  const sideways = s.sideways ?? (Math.max(x, y) < SLOP ? null : x > y);
  if (!sideways) return { ...s, at, moved, sideways };

  const by = dx / width;
  const peak = Math.max(s.peak, speed);
  return {
    ...s,
    at,
    moved,
    sideways,
    // One swipe turns one page.
    position: clamp(
      s.position + by,
      Math.min(s.position, s.base - 1),
      Math.max(s.position, s.base + 1),
    ),
    travel: s.travel + by,
    recent: [...s.recent.filter((r) => at - r.at < RECENT), { at, by }],
    peak,
    way: Math.sign(dx) || s.way,
    low: speed,
    spent: !fingers && peak >= FAST && speed < peak * 0.7,
  };
}

/** Where a swipe goes when it's let go, and how fast it was moving, in pages per second. */
export function letGo(s: Swipe, at: number, pages: number): { page: number; speed: number } {
  const by = s.recent.filter((r) => at - r.at < RECENT).reduce((sum, r) => sum + r.by, 0);
  // A flick can be over sooner than that; at least a frame, so one event isn't a sprint.
  const span = clamp(at - s.began, 16, RECENT);
  const speed = by / (span / 1000);
  const onward = Math.sign(speed) === Math.sign(s.travel);
  const flicked = onward ? s.base + Math.sign(speed) : s.base;
  const page = Math.abs(speed) > FLICK ? flicked : Math.round(s.position);
  // Past the ends the pages were already moving slower than the fingers.
  const stretched = s.position < 0 || s.position > pages - 1;
  return { page: clamp(page, 0, pages - 1), speed: stretched ? 0 : speed };
}

/** Where to draw a position: past the first and last page it gives less the further it goes. */
export function stretch(position: number, pages: number): number {
  const inside = clamp(position, 0, pages - 1);
  const past = Math.abs(position - inside) * PULL;
  return inside + Math.sign(position - inside) * ((past * GIVE) / (past + GIVE));
}

/** The position that is drawn at `drawn`, to pick up pages that are still springing back. */
export function unstretch(drawn: number, pages: number): number {
  const inside = clamp(drawn, 0, pages - 1);
  const past = Math.min(Math.abs(drawn - inside), GIVE * 0.95);
  return inside + Math.sign(drawn - inside) * ((past * GIVE) / (GIVE - past) / PULL);
}
