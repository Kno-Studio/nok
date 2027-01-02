import { hash, type Scene } from "./scene.ts";

/** Drops of ink that land, spread with an uneven edge, and dry. */
export const ink: Scene = {
  ramp: ".,:;*#",
  start: (cols, lines) => {
    const LASTS = 11;
    const drops = Math.max(5, Math.round((cols * lines) / 260));
    return (t) => {
      const wet = Array.from({ length: drops }, (_, i) => {
        const turn = t / LASTS + hash(i, 5);
        const nth = Math.floor(turn);
        const age = turn - nth;
        return {
          col: hash(i, nth) * cols,
          line: hash(nth, i + 40) * lines,
          size: (3 + hash(i, nth + 80) ** 2 * 13) * (1 - (1 - age) ** 4),
          dark: Math.min(1, age * 25) * (1 - age) ** 0.7,
          lean: hash(i, nth + 9) * 6,
        };
      });
      return (col, line) => {
        let most = 0;
        for (const { col: c, line: l, size, dark, lean } of wet) {
          const x = col - c;
          const y = (line - l) * 2;
          if (Math.abs(x) > size * 1.4 || Math.abs(y) > size * 1.4) continue;
          const turn = Math.atan2(y, x);
          const edge =
            size * (1 + 0.16 * Math.sin(turn * 3 + lean) + 0.1 * Math.sin(turn * 7 - lean));
          const from = Math.hypot(x, y) / edge;
          // Ink dries darkest at its rim.
          if (from < 1) most = Math.max(most, dark * (0.35 + 0.65 * from ** 4));
        }
        return most;
      };
    };
  },
};

/** Square tiles that turn over as a wave passes. */
export const tiles: Scene = {
  ramp: ".:+#",
  start: () => (t) => (col, line) => {
    const WIDE = 10;
    const TALL = 5;
    const c = Math.floor(col / WIDE);
    const l = Math.floor(line / TALL);
    const x = Math.abs((col % WIDE) - (WIDE - 2) / 2);
    const inGap = col % WIDE === WIDE - 1 || line % TALL === TALL - 1;
    if (inGap) return 0;
    const turn = Math.sin(t * 0.7 - c * 0.45 - l * 0.6 + hash(c, l) * 1.2);
    // Edge on, a tile is only a thin line.
    if (x > Math.abs(turn) * (WIDE / 2)) return 0;
    return turn > 0 ? 0.25 + hash(c, l) * 0.35 : 0.1;
  },
};

/** Sparks that sway as they rise from a low fire. */
export const embers: Scene = {
  ramp: ".'*o@",
  start: (_, lines) => (t) => {
    const tall = Math.max(3, lines * 0.16);
    const sway = (line: number) => 2.5 * Math.sin(line * 0.22 + t * 0.7) + Math.sin(line * 0.5 - t);
    return (col, line) => {
      const up = lines - line;
      const heat =
        1.1 -
        up / tall +
        0.35 * Math.sin(col * 0.16 + t * 1.3) * Math.sin(col * 0.07 - t * 0.9) +
        0.5 * (hash(col, Math.floor(line + t * 9)) - 0.5);
      const fire = up < tall * 1.6 ? Math.max(0, heat * 0.8) : 0;
      const lane = Math.round(col - sway(line));
      if (hash(lane, 7) > 0.3) return fire;
      const span = 9 + hash(lane, 8) * 22;
      const risen = hash(lane, 9) * span + t * (2.5 + hash(lane, 10) * 5);
      const behind = (((risen - up) % span) + span) % span;
      if (behind > 2) return fire;
      const flicker = 0.75 + 0.25 * Math.sin(t * 9 + lane);
      return Math.max(fire, (1 - behind / 3) * flicker * Math.max(0.4, 1.1 - up / (lines * 1.4)));
    };
  },
};

/** Ridges of sand, one behind the other. The near ones pass faster. */
export const dunes: Scene = {
  ramp: ".:-=*",
  start: (cols, lines) => {
    const APART = 7;
    const ridges = Math.ceil(lines / APART) + 2;
    return (t) => {
      const tops = Array.from({ length: ridges }, (_, r) => {
        const drift = t * (0.5 + r * 0.25);
        return Float32Array.from({ length: cols }, (_, col) => {
          const x = (col + drift) * (0.035 - r * 0.0012) + r * 2.1;
          // A long climb, then a steep fall, as the wind shapes them.
          const wave = Math.sin(x + 0.45 * Math.sin(x));
          return r * APART - 2 - wave * 3 - Math.sin(x * 0.37 + r) * 2;
        });
      });
      return (col, line) => {
        for (let r = ridges - 1; r >= 0; r--) {
          const top = tops[r]?.[col] ?? 0;
          const below = line - top;
          if (below < 0) continue;
          // The crest thins out within its line, which hides the steps.
          if (below < 1) return 1 - below * 0.85;
          const grain = hash(col + Math.floor(t * (1 + r * 0.25)), line + r * 50);
          const shade = Math.max(0, 1 - below / 6);
          return grain < shade * 0.75 ? shade * 0.6 : 0;
        }
        return 0;
      };
    };
  },
};
