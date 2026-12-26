import { beads, luck, string } from "./beads.ts";
import { clamp, type Drawing, type Point, smooth } from "./canvas.ts";

export const MARK =
  "M20 20 L50 20 C58 20 57 42 68 42 C79 42 78 20 86 20 L100 20 L100 42 C100 50 100 49 100 60 C100 71 100 70 100 78 L100 100 L70 100 C62 100 63 78 52 78 C41 78 42 100 34 100 L20 100 L20 78 C20 70 20 71 20 60 C20 49 20 50 20 42 Z";
const COPIES = 46;
const EACH = 104;
const cloth = beads(COPIES, EACH, true);

/** Evenly spaced points around the mark, measured from its middle. */
function around(path: string, count: number): Point[] {
  const fine: Point[] = [];
  let [x, y] = [20, 20];
  for (const [, letter, rest = ""] of path.matchAll(/([LCZ])([^LCZ]*)/g)) {
    const n = rest.trim().split(/\s+/).map(Number);
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] =
      letter === "C" ? n : letter === "L" ? [x, y, ...n, ...n] : [x, y, 20, 20, 20, 20];
    for (let i = 1; i <= 40; i++) {
      const [s, r] = [i / 40, 1 - i / 40];
      const bend = (p: number, q: number, u: number, v: number) =>
        r ** 3 * p + 3 * r * r * s * q + 3 * r * s * s * u + s ** 3 * v;
      fine.push([bend(x, a, c, e) - 60, bend(y, b, d, f) - 60]);
    }
    [x, y] = [e, f];
  }

  const lengths = [0];
  for (let i = 1; i <= fine.length; i++) {
    const [from, to] = [fine[i - 1] as Point, fine[i % fine.length] as Point];
    lengths.push((lengths[i - 1] as number) + Math.hypot(to[0] - from[0], to[1] - from[1]));
  }
  const total = lengths.at(-1) as number;
  return Array.from({ length: count }, (_, i) => {
    const at = lengths.findIndex((length) => length >= (i / count) * total);
    return fine[at] as Point;
  });
}
const outline = around(MARK, EACH);

/** The Nok mark, trailing copies of itself that come apart into beads. */
export const mark: Drawing = (sheet) => {
  const { g, w, h, t, ink, pointer } = sheet;
  const size = h * 0.52;
  const copies = Array.from({ length: COPIES }, (_, copy) => {
    const far = 1 - copy / (COPIES - 1);
    const x = w * (0.74 - far * 0.6) + Math.sin(t * 0.45 + far * 4) * w * 0.035 * far;
    const flow = h * 0.5 + Math.sin(t * 0.6 + far * 6.2) * h * 0.17 * far;
    // The body bends a little towards the cursor where it passes. The front stays put.
    const beside = Math.exp(-(((x - pointer.x) / (w * 0.17)) ** 2)) * smooth(clamp(far * 3));
    const y = flow + (clamp(pointer.y / h) - 0.5) * h * 0.32 * beside * pointer.near;
    const turn = Math.sin(t * 0.35 + far * 3.4) * 0.5 * far;
    const scale = (size / 80) * (1 - far * 0.35);
    return { far, x, y, cos: Math.cos(turn) * scale, sin: Math.sin(turn) * scale };
  });

  const look = { reach: h * 0.2, longest: size * 0.09, weight: clamp(h / 420) * 0.5 + 0.7 };
  string(sheet, cloth, look, (copy, bead) => {
    const { far, x, y, cos, sin } = copies[copy] as (typeof copies)[number];
    const [px, py] = outline[bead] as Point;
    const chance = luck(copy * EACH + bead);
    const free = smooth(clamp((far - 0.36) / 0.64)) * (0.45 + 0.55 * chance);
    const way = 3 * Math.sin(py * 0.04 + far * 5 - t * 0.4) + chance;
    const drift = free * h * (0.03 + 0.3 * chance ** 3);
    return [
      x + px * cos - py * sin + Math.cos(way) * drift - free * chance * w * 0.05,
      y + px * sin + py * cos + Math.sin(way) * drift,
      0.95 - far * 0.65,
      free * 1.25,
      chance,
    ];
  });

  const front = size / 80;
  g.save();
  g.translate(w * 0.74, h * 0.5);
  g.scale(front, front);
  g.translate(-60, -60);
  g.fillStyle = ink;
  g.fill(new Path2D(MARK));
  g.restore();
};
