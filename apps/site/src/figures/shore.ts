import { MARK } from "@nok/tokens";
import { beads, luck, string } from "./beads.ts";
import { clamp, type Drawing, type Sheet, splash } from "./canvas.ts";

const LINES = 17;
const EACH = 190;
/** The line the raft floats on. */
const AFLOAT = 7;
/** Seconds the raft takes to cross. */
const CROSSING = 150;
const cloth = beads(LINES, EACH);

function water({ w, h, t, pointer }: Sheet, x: number, line: number) {
  const near = (line + 1) / LINES;
  const far = x / Math.max(w, 700);
  const waves =
    Math.sin(far * 11 + t * 0.7 + line * 0.26) * 0.06 +
    Math.sin(far * 23 - t * 0.9 + line * 0.4) * 0.024 +
    Math.sin(far * 5 - t * 0.35) * 0.05;
  const swell = Math.exp(-(((x - pointer.x) / 130) ** 2)) * pointer.near * 0.17;
  return h * (0.38 + 0.5 * near ** 1.25 + waves * (0.5 + near * 0.7) - swell * near);
}

/** Water that swells under the cursor, with the Nok mark floating across it. */
export const shore: Drawing = (sheet) => {
  const { g, w, h, t, ink, paper, taps = [] } = sheet;
  string(sheet, cloth, { reach: 90, longest: Math.max(24, w / 40), weight: 1 }, (line, bead) => {
    const chance = luck(line * EACH + bead);
    const x = (bead / (EACH - 1)) * (w + 20) - 10;
    return [x, water(sheet, x, line), 0.1 + 0.9 * (line / (LINES - 1)), 0, chance];
  });

  const size = clamp(h / 150) * 44;
  const x = ((t / CROSSING + 0.3) % 1) * (w + size * 4) - size * 2;
  const level = water(sheet, x, AFLOAT);
  const slope = (water(sheet, x + 12, AFLOAT) - water(sheet, x - 12, AFLOAT)) / 24;
  const [, pushed] = splash(taps, x, level);
  g.save();
  // What's under the water line isn't drawn.
  g.beginPath();
  g.moveTo(x - size * 1.5, 0);
  for (let at = x - size * 1.5; at <= x + size * 1.5; at += 4)
    g.lineTo(at, water(sheet, at, AFLOAT));
  g.lineTo(x + size * 1.5, 0);
  g.closePath();
  g.clip();
  g.translate(x, level - size * 0.34 + pushed);
  g.rotate(Math.atan(slope) * 1.6 + Math.sin(t * 0.9) * 0.05);
  g.scale(size / 80, size / 80);
  g.translate(-60, -60);
  const shape = new Path2D(MARK);
  g.strokeStyle = paper;
  g.lineWidth = 12;
  g.stroke(shape);
  g.fillStyle = ink;
  g.fill(shape);
  g.restore();
};
