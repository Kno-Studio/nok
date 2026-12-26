import { beads, luck, string } from "./beads.ts";
import { clamp, type Drawing, smooth, TAU } from "./canvas.ts";

const LINES = 13;
const EACH = 92;
const BUNDLES = [
  { side: -1, phase: 0.4 },
  { side: 0, phase: 0 },
  { side: 1, phase: 2.5 },
];
const cloth = beads(LINES * BUNDLES.length, EACH);

/** One river of beads. Branches peel away from it, turn over, and flow back in. */
export const worktrees: Drawing = (sheet) => {
  const { w, t } = sheet;
  // Tall frames would pull the streams too far apart.
  const h = Math.min(sheet.h, w * 0.95);
  const gap = h * 0.0125;
  const flow = t * 1.5;

  string(
    sheet,
    cloth,
    { reach: h * 0.3, longest: w * 0.05, weight: clamp(w / 640) * 0.7 + 0.6 },
    (row, bead) => {
      const { side, phase } = BUNDLES[Math.floor(row / LINES)] as (typeof BUNDLES)[number];
      const line = row % LINES;
      const chance = luck(row * 977 + bead - Math.floor(flow));
      const x = (bead - 2 + (flow % 1) + luck(row)) / (EACH - 5);

      const turn = 0.5 + 0.5 * Math.sin(x * 4.4 - t * 0.32 + phase);
      const out = side ? smooth(turn) : 0;
      // Beads work loose while they change course, and settle once they're there.
      const free = side ? Math.max(0, Math.sin(out * Math.PI)) ** 3 : 0;
      const offset = (line - (LINES - 1) / 2) * gap * Math.cos(out * Math.PI) * (1 + out * 0.45);
      const drift = Math.sin(x * 5 - t * 0.5) * h * 0.028;
      const wave = Math.sin(x * 7 - t * 0.7 + phase + line * 0.07) * h * 0.02 * out;
      const spray = Math.sin(chance * 40 + t * 0.5) * h * 0.13 * chance ** 2 * free;
      const y = sheet.h / 2 + side * (LINES * gap + h * 0.18 * out) + offset + drift + wave + spray;

      const front = 0.72 + 0.28 * Math.cos((line / LINES) * TAU + out * 3);
      const slip = Math.cos(chance * 90) * w * 0.02 * free;
      return [x * w + slip, y, front, free * 1.6, chance];
    },
  );
};
