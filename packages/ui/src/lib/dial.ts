/** Sizes in px. `height` matches the dial's h-52; `reach` is how many lines show either side. */
export const DIAL = { pitch: 12, height: 208, reach: 8, wheel: 48 };

/** Which line is `y` px from the middle, when the dial is at `position`. */
export const lineAt = (position: number, y: number) => Math.round(position + y / DIAL.pitch);

/** How many lines a flick carries on for, from its speed in lines per ms. */
export const flick = (speed: number) => Math.max(-20, Math.min(20, speed * 220));

/** A line is longest in the middle, and swells again under the pointer, like a wave. */
export function lineWidth(fromMiddle: number, fromPointer: number | null): number {
  const middle = Math.exp(-(fromMiddle ** 2) / 1.5);
  const pointer = fromPointer === null ? 0 : Math.exp(-(fromPointer ** 2) / 3);
  return 8 + 12 * Math.max(middle, pointer);
}

export function visibleLines(position: number, count: number): number[] {
  const from = Math.max(0, Math.ceil(position - DIAL.reach));
  const to = Math.min(count - 1, Math.floor(position + DIAL.reach));
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
}
