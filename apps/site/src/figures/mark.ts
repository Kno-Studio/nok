import type { Drawing } from "./canvas.ts";

export const MARK =
  "M20 20 L50 20 C58 20 57 42 68 42 C79 42 78 20 86 20 L100 20 L100 42 C100 50 100 49 100 60 C100 71 100 70 100 78 L100 100 L70 100 C62 100 63 78 52 78 C41 78 42 100 34 100 L20 100 L20 78 C20 70 20 71 20 60 C20 49 20 50 20 42 Z";
const COPIES = 56;

/** The Nok mark, pulled through space like a stack of cut paper. */
export const mark: Drawing = ({ g, w, h, t, ink, paper }) => {
  const outline = new Path2D(MARK);
  const size = h * 0.52;

  for (let copy = 0; copy < COPIES; copy++) {
    const near = copy / (COPIES - 1);
    const far = 1 - near;
    const scale = (size / 80) * (1 - far * 0.35);
    const x = w * (0.72 - far * 0.56) + Math.sin(t * 0.45 + far * 4) * w * 0.035 * far;
    const y = h * 0.5 + Math.sin(t * 0.6 + far * 6.2) * h * 0.17 * far;

    g.save();
    g.translate(x, y);
    g.rotate(Math.sin(t * 0.35 + far * 3.4) * 0.5 * far);
    g.scale(scale, scale);
    g.translate(-60, -60);
    g.fillStyle = near === 1 ? ink : paper;
    g.fill(outline);
    g.lineWidth = 0.85 / scale;
    g.stroke(outline);
    g.restore();
  }
};
