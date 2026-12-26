import { beads, luck, string } from "./beads.ts";
import { clamp, type Drawing } from "./canvas.ts";

const ROWS = 34;
const EACH = 100;
const cloth = beads(ROWS, EACH);
const hill = (away: number, width: number) => Math.exp(-((away / width) ** 2));

/** Every row is a thread, and each one carries the same marks. */
export const memory: Drawing = (sheet) => {
  const { w, h, t } = sheet;
  const turn = 0.5 + 0.16 * Math.sin(t * 0.2);
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  const size = Math.min(w * 0.42, h * 0.52);
  // A reader passes over the rows, back to front, and lifts the beads as it goes.
  const reader = ((t * 0.16) % 1.7) - 0.35;

  string(
    sheet,
    cloth,
    { reach: size * 0.5, longest: size * 0.12, weight: clamp(w / 640) * 0.7 + 0.6 },
    (row, bead) => {
      const chance = luck(row * EACH + bead);
      const depth = row / (ROWS - 1);
      const [x, z] = [(bead / (EACH - 1)) * 2 - 1, depth * 2 - 1];

      const marks =
        hill(Math.hypot(x + 0.36, z * 0.75 + 0.1), 0.27) * (0.74 + 0.08 * Math.sin(t * 0.7)) +
        hill(Math.hypot(x - 0.42, z * 0.75 - 0.12), 0.19) * (0.5 + 0.07 * Math.cos(t * 0.6)) -
        hill(Math.hypot(x - 0.05, z + 0.55), 0.24) * 0.2;
      const ripple = 0.025 * Math.sin(x * 5 + t * 0.8) * Math.cos(z * 4 - t * 0.5);
      const read = hill(depth - reader, 0.1);
      const lift = read * (0.08 + 0.55 * chance ** 4);
      const sway = read * Math.sin(chance * 30 + t) * 0.06;

      const [rx, rz] = [(x + sway) * ct - z * st, (x + sway) * st + z * ct];
      const near = size / (1 - rz * 0.16);
      const y = rz * 0.5 - (marks + ripple + lift);
      const front = clamp(rz * 0.34 + 0.52 + marks * 0.35);
      return [w / 2 + rx * near * 0.8, h * 0.575 + y * near * 0.92, front, read * 1.5, chance];
    },
  );
};
