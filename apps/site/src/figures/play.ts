import { drawings, type FigureName } from "./index.ts";

interface Figure {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  name: FigureName;
  t: number;
  seen: boolean;
  speed: number;
  goal: number;
}

const css = getComputedStyle(document.documentElement);
const color = (name: string) => css.getPropertyValue(`--color-${name}`);
const colors = { ink: color("ink"), paper: color("paper"), dots: color("line") };

function paint({ canvas, g, name, t }: Figure) {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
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
  drawings[name]({ g, w, h, t, ink: colors.ink, paper: colors.paper });
}

const figures = [...document.querySelectorAll<HTMLCanvasElement>("canvas[data-figure]")].flatMap(
  (canvas, i): Figure[] => {
    const g = canvas.getContext("2d");
    if (!g) return [];
    const name = canvas.dataset.figure as FigureName;
    return [{ canvas, g, name, t: 3 + i * 1.6, seen: false, speed: 1, goal: 1 }];
  },
);

const buttons = document.querySelectorAll<HTMLButtonElement>("[data-motion]");
let playing = false;
let last = 0;

function frame(now: number) {
  if (!playing) return;
  const dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
  last = now;
  for (const figure of figures) {
    if (!figure.seen) continue;
    figure.speed += (figure.goal - figure.speed) * dt * 4;
    figure.t += dt * figure.speed;
    paint(figure);
  }
  requestAnimationFrame(frame);
}

function play(on: boolean) {
  if (on && !playing) requestAnimationFrame(frame);
  playing = on;
  for (const button of buttons) {
    button.hidden = false;
    button.textContent = on ? "Pause" : "Play";
    button.setAttribute("aria-label", on ? "Pause the drawings" : "Play the drawings");
  }
}

const watch = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const figure = figures.find(({ canvas }) => canvas === target);
    if (figure) figure.seen = isIntersecting;
  }
});
const resize = new ResizeObserver(() => figures.forEach(paint));

for (const figure of figures) {
  watch.observe(figure.canvas);
  resize.observe(figure.canvas);
  figure.canvas.addEventListener("pointerenter", () => {
    figure.goal = 2.6;
  });
  figure.canvas.addEventListener("pointerleave", () => {
    figure.goal = 1;
  });
}
for (const button of buttons) button.addEventListener("click", () => play(!playing));

const calm = matchMedia("(prefers-reduced-motion: reduce)");
calm.addEventListener("change", () => play(!calm.matches));
play(!calm.matches);
