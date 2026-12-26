import { beads, luck, stream, string } from "./beads.ts";
import { clamp, type Drawing, mix, smooth, TAU } from "./canvas.ts";

const BAND = 13;
const EACH = 120;
const APART = 0.52;
const cloth = beads(BAND * 2, EACH, true);

/** Two repos as two linked rings. Beads cross from each one to the other. */
export const spaces: Drawing = (sheet) => {
  const { w, h, t, pointer } = sheet;
  const scale = Math.min(w * 0.245, h * 0.3);
  const lean = clamp(pointer.x / w) * 2 - 1;
  const turn = 2.95 + mix(0.55 * Math.sin(t * 0.24), lean * 0.4, pointer.near);
  const tilt = 0.5 + 0.16 * Math.sin(t * 0.27);
  const [ct, st, cp, sp] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];

  const ribbon = (ring: number, along: number, across: number) => {
    const twist = along + t * 0.3 + ring * 1.3;
    const radius = 1 + across * Math.cos(twist);
    const [flat, side] = [Math.sin(along) * radius, across * Math.sin(twist)];
    const x = Math.cos(along) * radius + (ring ? APART : -APART);
    return ring ? [x, side, flat] : [x, flat, side];
  };

  string(
    sheet,
    cloth,
    { reach: scale * 0.95, longest: scale * 0.16, weight: clamp(w / 640) * 0.7 + 0.6 },
    (line, bead) => {
      const chance = luck(line * EACH + bead);
      const home = line < BAND ? 0 : 1;
      const across = (((line % BAND) / (BAND - 1)) * 2 - 1) * 0.33;
      const along = (bead / EACH) * TAU + t * 0.07;
      // Two gaps travel round the rings, and the beads in them change places.
      const at = t * 0.1 + (bead / EACH) * 2 + chance * 0.1;
      const swaps = Math.floor(at);
      const blend = smooth(clamp((at - swaps - 0.74) / 0.26));
      const free = Math.sin(blend * Math.PI);
      const now = (home + swaps) % 2;

      let [x = 0, y = 0, z = 0] = ribbon(now, along, across);
      if (blend > 0) {
        const [nextX = 0, nextY = 0, nextZ = 0] = ribbon(1 - now, along, across);
        const drift = stream(x, y, z, t, chance);
        x = mix(x, nextX, blend) + drift[0] * free * 1.2;
        y = mix(y, nextY, blend) + drift[1] * free * 1.2;
        z = mix(z, nextZ, blend) + drift[2] * free * 1.2;
      }

      const [rx, rz] = [x * ct + z * st, z * ct - x * st];
      const [ry, depth] = [y * cp - rz * sp, rz * cp + y * sp];
      const near = (6.5 / (6.5 - depth)) * scale;
      return [w / 2 + rx * near, h / 2 + ry * near, depth * 0.36 + 0.58, free * 1.2, chance];
    },
  );
};
