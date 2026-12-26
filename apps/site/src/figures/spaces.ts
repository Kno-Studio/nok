import { cutout, type Drawing, mix, type Point, smooth, TAU } from "./canvas.ts";

interface Stack {
  x: number;
  y: number;
  phase: number;
}

const SHEETS = 22;
const STACKS: Stack[] = [
  { x: 22, y: 53, phase: 0 },
  { x: 50, y: 42, phase: 2.1 },
  { x: 78, y: 31, phase: 4.2 },
];
const CORNERS: Point[] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

/** Each repo is a stack of paper; one line runs through them all. */
export const spaces: Drawing = (sheet) => {
  const { g, w, h, t, ink } = sheet;
  const unit = w / 100;

  const place = ({ x: left, y: top, phase }: Stack, a: number, b: number, level: number): Point => {
    const turn =
      Math.sin(t * 0.35 + phase) * 0.16 + level * 0.026 * Math.sin(t * 0.42 + phase * 1.4);
    const x = a * Math.cos(turn) - b * Math.sin(turn);
    const y = a * Math.sin(turn) + b * Math.cos(turn);
    const lift = level * (1.02 + 0.3 * Math.sin(t * 0.55 + phase));
    const wave =
      Math.sin(a * 2.4 + t * 0.8 + phase + level * 0.13) * 1.7 +
      Math.cos(b * 2.2 - t * 0.6 + phase + level * 0.1) * 1.4;
    return [
      (left + (x - y) * 10) * unit,
      (top + 13 + (x + y) * 5.4 - lift + wave * (level / SHEETS)) * unit,
    ];
  };

  const outline = (stack: Stack, level: number) =>
    CORNERS.flatMap(([ax, ay], i) => {
      const [bx, by] = CORNERS[(i + 1) % 4] as Point;
      return Array.from({ length: 14 }, (_, j) =>
        place(stack, mix(ax, bx, j / 14), mix(ay, by, j / 14), level),
      );
    });

  for (const stack of STACKS.toReversed()) {
    for (let level = 0; level <= SHEETS; level++) {
      cutout(sheet, outline(stack, level), level === SHEETS ? 1.2 : 0.75);
    }
  }

  const tops = STACKS.map((stack) => place(stack, 0, 0, SHEETS));
  const stops: Point[] = [[-6 * unit, h * 0.3], ...tops, [106 * unit, h * 0.5]];
  const thread = stops.slice(1).flatMap((to, i) => {
    const from = stops[i] as Point;
    const swing = (i % 2 ? -1 : 1) * (10 + 3 * Math.sin(t * 0.7 + i)) * unit;
    return Array.from({ length: 41 }, (_, j): Point => {
      const along = j / 40;
      const y = mix(from[1], to[1], smooth(along)) + Math.sin(along * Math.PI) * swing;
      return [mix(from[0], to[0], along), y];
    });
  });

  g.lineCap = "round";
  for (let i = 1; i < thread.length; i++) {
    const [from, to] = [thread[i - 1] as Point, thread[i] as Point];
    const run = ((((i / thread.length) * 3 - t * 0.35) % 1) + 1) % 1;
    const thick = smooth(Math.max(0, 1 - Math.abs(run - 0.5) * 5));
    g.lineWidth = (0.56 + 1.05 * thick) * unit;
    g.beginPath();
    g.moveTo(...from);
    g.lineTo(...to);
    g.stroke();
  }

  g.fillStyle = ink;
  for (const [x, y] of tops) {
    g.beginPath();
    g.ellipse(x, y, 2.1 * unit, 1.5 * unit, 0, 0, TAU);
    g.fill();
  }
};
