import { type Point, trace } from "./canvas.ts";

/** The logo in the header rolls past like a flicked paper drum, every few seconds and on hover. */
const EVERY = 5000;
const LASTS = 1.3;
/** Empty drum past the edge of the tile, on the logo's own 80 by 80 grid. */
const SPARE = 15;
const PASSES = 3;
const PULL = 9.5;
const DRAG = 0.8;
const SWING = PULL * Math.sqrt(1 - DRAG * DRAG);
/** How long a film camera's shutter stays open. */
const SHUTTER = 1 / 48;
const STEPS = 17;

/** From one logo to the next, so that only one is in a tile this tall when the drum stops. */
export const spacing = (tile: number) => 40 + tile / 2 + SPARE;

/** Where the drum is after `s` seconds, and how fast it turns: a spring with a lot of friction. */
export function drum(s: number, apart: number): { at: number; speed: number } {
  if (s <= 0) return { at: 0, speed: 0 };
  const fade = Math.exp(-DRAG * PULL * s);
  const [sin, cos] = [Math.sin(SWING * s), Math.cos(SWING * s)];
  return {
    at: (1 - fade * (cos + ((DRAG * PULL) / SWING) * sin)) * apart * PASSES,
    speed: ((PULL * PULL) / SWING) * fade * sin * apart * PASSES,
  };
}

function print(g: CanvasRenderingContext2D, outline: Point[], s: number, apart: number) {
  const { at, speed } = drum(s, apart);
  const bend = speed ** 2 / (speed ** 2 + 350 ** 2);
  const radius = 62 / Math.max(bend, 0.001);
  const edge = Math.acos(radius / (radius + 150));
  for (let pass = -1; pass <= PASSES + 1; pass++) {
    const middle = at - pass * apart;
    if (Math.abs(middle) - 40 > edge * radius) continue;
    const bent = outline.map(([x, y]): Point => {
      const angle = Math.max(-edge, Math.min(edge, (y + middle) / radius));
      const scale = 150 / (150 + radius * (1 - Math.cos(angle)));
      return [x * scale, radius * Math.sin(angle)];
    });
    trace(g, bent, true);
    g.fill();
  }
}

const logos = () => document.querySelectorAll<HTMLElement>("[data-logo]");

function paint(logo: HTMLElement, outline: Point[], s: number) {
  const [canvas, svg] = [logo.querySelector("canvas"), logo.querySelector("svg")];
  const g = canvas?.getContext("2d");
  if (!canvas || !svg || !g) return;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const [w, h] = [canvas.clientWidth * ratio, canvas.clientHeight * ratio];
  // Setting the size also clears the canvas.
  [canvas.width, canvas.height] = [w, h];
  const scale = (svg.clientWidth * ratio) / 80;
  const apart = spacing(h / scale);
  g.setTransform(scale, 0, 0, scale, w / 2, h / 2);
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = 1 / STEPS;
  for (let i = 0; i < STEPS; i++) print(g, outline, s - (SHUTTER * i) / STEPS, apart);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-in";
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = getComputedStyle(logo).color;
  g.fillRect(0, 0, w, h);
}

export function startLogo() {
  const path = document.querySelector<SVGPathElement>("[data-logo] path");
  if (!path) return;
  const length = path.getTotalLength();
  const outline = Array.from({ length: 160 }, (_, i): Point => {
    const { x, y } = path.getPointAtLength((i / 160) * length);
    return [x - 60, y - 60];
  });
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let began = 0;

  const frame = (now: number) => {
    const s = (now - began) / 1000;
    const done = s >= LASTS;
    for (const logo of logos()) {
      logo.toggleAttribute("data-turning", !done);
      if (!done) paint(logo, outline, s);
    }
    if (done) began = 0;
    else requestAnimationFrame(frame);
  };
  const turn = () => {
    if (began || calm.matches || document.hidden || "still" in document.documentElement.dataset)
      return;
    began = performance.now();
    requestAnimationFrame(frame);
  };

  setTimeout(turn, "intro" in document.documentElement.dataset ? 1800 : 800);
  setInterval(turn, EVERY);
  document.addEventListener("pointerover", ({ target, relatedTarget }) => {
    const logo = target instanceof Element && target.closest("[data-logo]");
    if (logo && !(relatedTarget instanceof Node && logo.contains(relatedTarget))) turn();
  });
}
