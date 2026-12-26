import { beads, luck, stream, string } from "./beads.ts";
import { clamp, type Drawing, mix, smooth, TAU } from "./canvas.ts";

const LINES = 30;
const EACH = 116;
const cloth = beads(LINES, EACH, true);

type Solid = (across: number, along: number) => [x: number, y: number, z: number];

const ring: Solid = (across, along) => {
  const a = across * TAU + along * 2;
  const r = 0.7 + 0.34 * Math.cos(a);
  return [r * Math.cos(along), 0.34 * Math.sin(a), r * Math.sin(along)];
};

const bloom: Solid = (across, along) => {
  const a = (0.02 + across * 0.96) * Math.PI;
  const r = 0.82 + 0.2 * Math.sin(a) ** 3 * Math.cos(along * 6 + a * 2);
  return [r * Math.sin(a) * Math.cos(along), r * Math.cos(a), r * Math.sin(a) * Math.sin(along)];
};

const hourglass: Solid = (across, along) => {
  const y = across * 2 - 1;
  const r = 0.15 + 0.6 * Math.abs(y) ** 1.7;
  const a = along + y * 1.2;
  return [r * Math.cos(a), y * 0.7, r * Math.sin(a)];
};

const SOLIDS = [ring, bloom, hourglass];

/** The same beads come apart and gather again as the next solid. */
export const agents: Drawing = (sheet) => {
  const { w, h, t } = sheet;
  const size = Math.min(w, h) * 0.44;
  const [turn, tip] = [t * 0.22, 0.5 + 0.22 * Math.sin(t * 0.19)];
  const [ct, st, cp, sp] = [Math.cos(turn), Math.sin(turn), Math.cos(tip), Math.sin(tip)];
  const look = { reach: size * 0.62, longest: size * 0.11, weight: clamp(size / 260) * 0.7 + 0.6 };

  string(sheet, cloth, look, (line, bead) => {
    const chance = luck(line * EACH + bead);
    const across = line / LINES;
    const at = t * 0.13 + 0.24 * Math.abs((bead / EACH) * 2 - 1) + chance * 0.1;
    const index = Math.floor(at);
    const blend = smooth(clamp((at - index - 0.66) / 0.34));
    const along = (bead / EACH) * TAU + t * 0.09;

    let [x, y, z] = (SOLIDS[index % SOLIDS.length] as Solid)(across, along);
    const free = Math.sin(blend * Math.PI);
    if (blend > 0) {
      const next = (SOLIDS[(index + 1) % SOLIDS.length] as Solid)(across, along);
      [x, y, z] = [mix(x, next[0], blend), mix(y, next[1], blend), mix(z, next[2], blend)];
      const drift = stream(x, y, z, t, chance);
      [x, y, z] = [x + drift[0] * free, y + drift[1] * free, z + drift[2] * free];
    }

    const [rx, rz] = [x * ct - z * st, x * st + z * ct];
    const [ry, depth] = [y * cp - rz * sp, y * sp + rz * cp];
    const near = size / (1 - depth * 0.22);
    return [w / 2 + rx * near, h / 2 + ry * near, depth * 0.5 + 0.5, free * 1.3, chance];
  });
};
