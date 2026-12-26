import { clamp, type Drawing, type Point, smooth, TAU, trace } from "./canvas.ts";

const LINES = 14;
const BRANCHES = [
  { side: -1, start: 0.12, end: 0.86, reach: 0.27, phase: 0 },
  { side: 0, start: 0, end: 1, reach: 0, phase: 0 },
  { side: 1, start: 0.26, end: 0.97, reach: 0.27, phase: 2.4 },
];

/** Work leaves the main line in bundles of its own, then comes back to it. */
export const worktrees: Drawing = ({ g, w, h, t, ink }) => {
  const gap = h * 0.0085;
  const span = LINES * gap;

  for (const { side, start, end, reach, phase } of BRANCHES) {
    const away = (x: number) => {
      const along = clamp((x - start) / (end - start));
      return smooth(clamp(along / 0.32)) * smooth(clamp((1 - along) / 0.32));
    };
    const spot = (x: number, line: number): Point => {
      const out = side ? away(x) : 0;
      const offset = line - (LINES - 1) / 2;
      const twist = Math.cos(out * Math.PI * (0.5 + 0.5 * Math.sin(t * 0.3 + phase)) + x * out * 3);
      const wave = Math.sin(x * 9 - t * 0.9 + phase + line * 0.05) * h * 0.022 * (0.25 + out);
      const y = h / 2 + side * (span + h * reach * out) + offset * gap * (1 + out * 0.75 * twist);
      return [x * w, y + wave];
    };

    for (let line = 0; line < LINES; line++) {
      trace(
        g,
        Array.from({ length: 121 }, (_, i) => spot(i / 120, line)),
      );
      g.lineWidth = line === 0 || line === LINES - 1 ? 1.2 : 0.75;
      g.stroke();
    }

    g.fillStyle = ink;
    for (let i = 0; i < 3; i++) {
      const x = (i / 3 + t * 0.035 + phase * 0.1) % 1;
      const [px, py] = spot(x, (LINES - 1) / 2);
      g.beginPath();
      g.arc(px, py, w * 0.013, 0, TAU);
      g.fill();
    }
  }
};
