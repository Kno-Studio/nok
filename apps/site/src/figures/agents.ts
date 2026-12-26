import { clamp, cutout, type Drawing, mix, type Point, smooth, TAU, trace } from "./canvas.ts";

const RINGS = 34;
const SHAPES: ((angle: number) => number)[] = [
  (a) => 0.8 + 0.2 * Math.cos(a * 8),
  (a) => 0.74 / (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** 0.2,
  (a) => 0.76 + 0.24 * Math.cos(a * 3),
  (a) => 0.72 + 0.28 * Math.abs(Math.cos(a * 2.5)),
];

/** One shape hands over to the next, from the outside in. */
export const agents: Drawing = (sheet) => {
  const { g, w, h, t, ink } = sheet;
  const size = Math.min(w, h) * 0.47;

  for (let ring = 0; ring < RINGS; ring++) {
    const depth = ring / RINGS;
    const at = t * 0.16 + (1 - depth) * 0.85;
    const index = Math.floor(at);
    const blend = smooth(clamp((at - index - 0.25) / 0.5));
    const from = SHAPES[index % 4] as (a: number) => number;
    const to = SHAPES[(index + 1) % 4] as (a: number) => number;
    const turn = depth * 1.5 * Math.sin(t * 0.3) + t * 0.07;
    const radius = size * (1 - depth) ** 0.92;
    const cx = w / 2 + Math.sin(t * 0.5 + depth * 2.2) * size * 0.13 * depth;
    const cy = h / 2 + Math.cos(t * 0.43 + depth * 2.2) * size * 0.13 * depth;

    const points = Array.from({ length: 220 }, (_, i): Point => {
      const a = (i / 220) * TAU;
      const r = radius * mix(from(a), to(a), blend);
      return [cx + Math.cos(a + turn) * r, cy + Math.sin(a + turn) * r];
    });
    cutout(sheet, points, 0.75 + 1.1 * (1 - Math.abs(blend - 0.5) * 2));
    if (ring === RINGS - 1) {
      trace(g, points, true);
      g.fillStyle = ink;
      g.fill();
    }
  }
};
