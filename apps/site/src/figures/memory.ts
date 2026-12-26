import { type Drawing, type Point, trace } from "./canvas.ts";

const ROWS = 30;

/** Every row is a thread, and each one carries the same marks. */
export const memory: Drawing = ({ g, w, h, t, paper }) => {
  const hill = (x: number, at: number, width: number) => Math.exp(-(((x - at) / width) ** 2));

  for (let row = 0; row < ROWS; row++) {
    const depth = row / (ROWS - 1);
    const base = h * (0.33 + depth * 0.56);
    const sway = Math.sin(t * 0.4 + depth * 3.2) * 0.035;
    const points = Array.from({ length: 141 }, (_, i): Point => {
      const x = i / 140;
      const marks =
        hill(x, 0.34 + sway, 0.085) * (0.2 + 0.035 * Math.sin(t * 0.7 + depth * 5)) +
        hill(x, 0.65 + sway * 0.7, 0.05) * (0.13 + 0.03 * Math.cos(t * 0.6 + depth * 4));
      const grain = Math.sin(x * 34 + row * 1.9 + t * 0.8) * Math.sin(x * 13 - row) * 0.006;
      return [x * w, base - (marks + grain * hill(x, 0.5, 0.3)) * h];
    });

    trace(g, [...points, [w, h], [0, h]], true);
    g.fillStyle = paper;
    g.fill();
    trace(g, points);
    g.lineWidth = row === ROWS - 1 ? 1.4 : 0.85;
    g.stroke();
  }
};
