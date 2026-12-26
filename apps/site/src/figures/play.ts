import { onTheme, siteColor } from "../theme.ts";
import type { Pointer } from "./canvas.ts";
import { redrawCopies } from "./copies.ts";
import { playFilms } from "./film.ts";
import { drawings, type FigureName } from "./index.ts";
import { follow } from "./pointer.ts";

interface Figure {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  name: FigureName;
  t: number;
  /** The same drawing shown elsewhere on the page. */
  twins: HTMLCanvasElement[];
  pointer: Pointer;
}

const read = () => ({
  ink: siteColor("ink"),
  paper: siteColor("paper"),
  dots: siteColor("line"),
  dark: document.documentElement.dataset.theme === "dark",
});
let colors = read();

function paint({ canvas, g, name, t, twins, pointer }: Figure) {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (!w) return;
  const [width, height] = [Math.round(w * ratio), Math.round(h * ratio)];
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);

  const gap = Math.min(24, w / 14);
  g.fillStyle = colors.dots;
  for (let x = gap / 2; x < w; x += gap) {
    for (let y = gap / 2; y < h; y += gap) g.fillRect(x, y, 1, 1);
  }

  g.strokeStyle = colors.ink;
  g.lineJoin = "round";
  drawings[name]({ g, w, h, t, ...colors, pointer });
  redrawCopies(canvas);
  for (const twin of twins) {
    twin.width = canvas.width;
    twin.height = canvas.height;
    twin.getContext("2d")?.drawImage(canvas, 0, 0);
    redrawCopies(twin);
  }
}

const figures = [...document.querySelectorAll<HTMLCanvasElement>("canvas[data-figure]")].flatMap(
  (canvas, i): Figure[] => {
    const g = canvas.getContext("2d");
    if (!g) return [];
    const name = canvas.dataset.figure as FigureName;
    return [
      {
        canvas,
        g,
        name,
        t: 3 + i * 1.6,
        twins: [],
        pointer: { x: 0, y: 0, near: 0 },
      },
    ];
  },
);

const seen = new Set<Element>();
const findButtons = () => document.querySelectorAll<HTMLButtonElement>("[data-motion]");
let playing = false;
let last = 0;

function frame(now: number) {
  if (!playing) return;
  const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
  last = now;
  for (const figure of figures) {
    const visible = [figure.canvas, ...figure.twins].filter((canvas) => seen.has(canvas));
    if (!visible.length) continue;
    follow(figure.pointer, visible, dt);
    figure.t += dt;
    paint(figure);
  }
  requestAnimationFrame(frame);
}

function play(on: boolean) {
  if (on && !playing) requestAnimationFrame(frame);
  playing = on;
  document.documentElement.toggleAttribute("data-still", !on);
  playFilms(on);
  for (const button of findButtons()) {
    button.hidden = false;
    button.textContent = on ? "Pause" : "Play";
    button.setAttribute("aria-label", on ? "Pause all motion" : "Play all motion");
  }
}

const watch = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) seen.add(target);
    else seen.delete(target);
  }
});
const resize = new ResizeObserver(() => figures.forEach(paint));

export function addTwin(source: HTMLCanvasElement, twin: HTMLCanvasElement) {
  const figure = figures.find(({ canvas }) => canvas === source);
  if (!figure) return;
  figure.twins.push(twin);
  watch.observe(twin);
  paint(figure);
}

export function removeTwins() {
  for (const figure of figures) {
    for (const twin of figure.twins) {
      watch.unobserve(twin);
      seen.delete(twin);
    }
    figure.twins = [];
  }
}

for (const figure of figures) {
  watch.observe(figure.canvas);
  resize.observe(figure.canvas);
}
document.addEventListener("click", ({ target }) => {
  if (target instanceof Element && target.closest("[data-motion]")) play(!playing);
});

onTheme(() => {
  colors = read();
  figures.forEach(paint);
});

const calm = matchMedia("(prefers-reduced-motion: reduce)");
calm.addEventListener("change", () => play(!calm.matches));
play(!calm.matches);
