import { clamp, smooth } from "./canvas.ts";

/** When the site opens, a huge logo shrinks to the middle, then breaks into particles. */
const SHRINK = 0.42;
const HOLD = 0.1;
/** The break crosses the logo in `SPREAD` seconds, and each particle lasts up to `LIFE`. */
const SPREAD = 0.26;
const LIFE = 0.5;
const BREAK = SHRINK + HOLD;
export const INTRO = BREAK + SPREAD + LIFE;
/** How long a film camera's shutter stays open. */
const SHUTTER = 1 / 48;
const STEPS = 51;
/** The logo's size at its smallest, in pixels. */
const SMALL = 132;
/** A circle this wide, on the logo's 80 by 80 grid, fits inside its middle. */
const SOLID = 17;
/** Particles across the logo. */
const ACROSS = 66;
const CELL = 80 / ACROSS;

/** The way the wind blows: right and a little up. */
const WIND = -0.45;

interface Particle {
  x: number;
  y: number;
  /** Seconds after the break starts. */
  starts: number;
  life: number;
  way: number;
  far: number;
  curl: number;
}

/** How large the logo is after `t` seconds: 1 fills the window, 0 is its smallest. */
export const size = (t: number) => (1 - clamp(t / SHRINK)) ** 4;

/** One for each square of the logo's grid, leaving from the top right first. */
export function particles(luck: () => number): Particle[] {
  return Array.from({ length: ACROSS ** 2 }, (_, i) => {
    const [x, y] = [((i % ACROSS) + 0.5) * CELL, (Math.floor(i / ACROSS) + 0.5) * CELL];
    const order = (80 - x + y) / 160;
    return {
      x: x - 40,
      y: y - 40,
      starts: SPREAD * (order * 0.7 + luck() * 0.3),
      life: LIFE * (0.55 + luck() * 0.45),
      way: WIND + (y - 40) * 0.012 + (luck() + luck() - 1) * 0.75,
      far: 0.1 + 0.9 * luck() ** 1.7,
      curl: Math.sin(x * 0.11 + y * 0.07) * 0.7 + (luck() - 0.5) * 0.6,
    };
  });
}

/** Lifts off, gets carried away, then slows down as if through air. */
function place({ x, y, way, far, curl }: Particle, s: number, reach: number) {
  const gone = 1 - Math.exp(-((Math.max(0, s) * 4.6) ** 1.5));
  const turn = way + curl * gone;
  return [
    x + Math.cos(turn) * far * reach * gone,
    y + Math.sin(turn) * far * reach * gone,
  ] as const;
}

export function playIntro(ink: string, paper: string) {
  const root = document.documentElement;
  const canvas = document.querySelector<HTMLCanvasElement>("[data-intro-logo]");
  const path = document.querySelector("[data-logo] path")?.getAttribute("d");
  const g = canvas?.getContext("2d");
  const finish = () => {
    delete root.dataset.intro;
    canvas?.remove();
  };
  if (!("intro" in root.dataset) || !canvas || !path || !g) return finish();

  const logo = new Path2D();
  logo.addPath(new Path2D(path), new DOMMatrix().translate(-60, -60));
  const cells = particles(Math.random);
  const specks = cells.filter(({ x, y }) => g.isPointInPath(logo, x, y));
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const [w, h] = [innerWidth * ratio, innerHeight * ratio];
  [canvas.width, canvas.height] = [w, h];
  const small = (SMALL * ratio) / 80;
  const large = Math.hypot(w, h) / 2 / SOLID;
  // Shrinking by the same factor each moment is what moving away looks like.
  const scale = (t: number) => small * (large / small) ** size(t);
  const reach = (Math.max(w, h) * 0.46) / small;
  const zoom = (s: number) => g.setTransform(s, 0, 0, s, w / 2, h / 2);

  const background = (alpha: number) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    g.globalAlpha = alpha;
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
    g.fillStyle = ink;
    g.strokeStyle = ink;
  };

  const shrink = (t: number) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, w, h);
    g.fillStyle = ink;
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 1 / STEPS;
    for (let i = 0; i < STEPS; i++) {
      zoom(scale(Math.max(0, t - (SHUTTER * i) / STEPS)));
      g.fill(logo);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "destination-over";
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
  };

  const scatter = (s: number) => {
    background(1 - smooth(clamp(s / 0.3)));
    zoom(small);
    // What hasn't left yet keeps the logo's smooth edges.
    g.save();
    g.beginPath();
    for (const { x, y, starts } of cells) {
      if (s <= starts) g.rect(x - CELL / 2, y - CELL / 2, CELL + 0.05, CELL + 0.05);
    }
    g.clip();
    g.fill(logo);
    g.restore();

    for (const speck of specks) {
      const age = s - speck.starts;
      if (age <= 0 || age >= speck.life) continue;
      const width = CELL * 0.9 * (1 - (age / speck.life) ** 2);
      const [x, y] = place(speck, age, reach);
      const [fromX, fromY] = place(speck, age - SHUTTER, reach);
      // The same ink spread over a longer streak is fainter.
      g.globalAlpha = Math.max(0.3, Math.sqrt(width / (width + Math.hypot(x - fromX, y - fromY))));
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(fromX, fromY);
      g.lineTo(x + 0.01, y);
      g.lineCap = "square";
      g.stroke();
    }
  };

  let t = 0;
  let last = 0;
  const frame = (now: number) => {
    // A slow frame while the page loads pauses the logo instead of skipping ahead.
    if (last) t += Math.min(1 / 30, (now - last) / 1000);
    last = now;
    if (t >= INTRO) return finish();
    if (t < BREAK) shrink(t);
    else scatter(t - BREAK);
    canvas.style.background = "none";
    requestAnimationFrame(frame);
  };
  const soon = new Promise((done) => setTimeout(done, 300));
  Promise.race([document.fonts.ready, soon]).then(() =>
    requestAnimationFrame(() => requestAnimationFrame(frame)),
  );
}
