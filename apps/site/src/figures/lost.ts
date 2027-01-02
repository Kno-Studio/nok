import { MARK } from "@nok/tokens";
import { beads, luck, stream, string } from "./beads.ts";
import { clamp, type Drawing, type Point, smooth } from "./canvas.ts";
import { around } from "./mark.ts";

const LINES = 15;
const EACH = 120;
const cloth = beads(LINES, EACH, true);
const outline = around(MARK, EACH);

/** The Nok mark losing its beads on one side and finding them again. */
export const lost: Drawing = (sheet) => {
  const { w, h, t } = sheet;
  const scale = (h * 0.56) / 80;
  const look = { reach: h * 0.25, longest: h * 0.06, weight: clamp(h / 420) * 0.5 + 0.7 };
  string(sheet, cloth, look, (line, bead) => {
    const [px, py] = outline[bead] as Point;
    const chance = luck(line * EACH + bead);
    const inner = 1 - line / LINES;
    const [x, y] = [px * inner * scale, py * inner * scale];
    // A gust crosses the mark, and the beads it passed come back.
    const gust = 0.5 + 0.5 * Math.sin(t * 0.55 - (x / h) * 2.6);
    const free = smooth(clamp(gust * 1.5 - 0.55)) * (0.35 + 0.65 * chance);
    const [dx, dy] = stream(x / h, y / h, inner, t, chance);
    return [
      w / 2 + x + (dx * 1.5 + 0.5 * chance) * free * h,
      h / 2 + y + dy * free * h * 1.2,
      0.45 + 0.55 * (line / LINES),
      free * 1.5,
      chance,
    ];
  });
};
