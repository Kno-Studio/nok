import type { Point } from "../figures/canvas.ts";

/** A spot on a box's edge, and the way out from there. */
export interface Edge {
  at: Point;
  out: Point;
}

/** Walks round a box. At the corners it turns on the spot, so wider outlines get round corners. */
export function edges(w: number, h: number, gap: number, turns = 7): Edge[] {
  const corners: Point[] = [
    [w, 0],
    [w, h],
    [0, h],
    [0, 0],
  ];
  return corners.flatMap((corner, side): Edge[] => {
    const from = corners[(side + 3) % 4] as Point;
    const angle = ((side - 1) * Math.PI) / 2;
    const steps = Math.max(1, Math.round((side % 2 ? h : w) / gap));
    const along = Array.from({ length: steps }, (_, i): Edge => {
      const part = i / steps;
      return {
        at: [from[0] + (corner[0] - from[0]) * part, from[1] + (corner[1] - from[1]) * part],
        out: [Math.cos(angle), Math.sin(angle)],
      };
    });
    const round = Array.from({ length: turns }, (_, i): Edge => {
      const turn = angle + (i / turns) * (Math.PI / 2);
      return { at: corner, out: [Math.cos(turn), Math.sin(turn)] };
    });
    return [...along, ...round];
  });
}
