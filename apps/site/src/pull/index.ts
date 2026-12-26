import { luck } from "../figures/beads.ts";
import { clamp, type Point, trace } from "../figures/canvas.ts";
import { onTheme, siteColor } from "../theme.ts";
import { type Edge, edges } from "./outline.ts";

/** Room around a button for its lines. */
const ROOM = 32;
const LINES = 14;
/** Above 1, lines crowd together at the button and thin out further away. */
const CROWD = 2.4;
/** How dark the lines get. */
const FAINT = 0.5;
/** How long the lines get to fly out before the link opens. */
const LET_GO = 180;

const calm = matchMedia("(prefers-reduced-motion: reduce)");
let ink = siteColor("ink");
onTheme(() => {
  ink = siteColor("ink");
});
const canvas = document.createElement("canvas");
const g = canvas.getContext("2d");
// Behind the page's words, in front of its paper.
canvas.style.cssText = "position:absolute;z-index:-1;pointer-events:none";
canvas.ariaHidden = "true";

let button: HTMLElement | undefined;
let edge: Edge[] = [];
let size: Point = [0, 0];
let cursor: Point = [0, 0];
let over = false;
let held = false;
/** Each runs from 0 to 1: lines out, lines pulled back in, lines let go. */
let [spread, pull, burst] = [0, 0, 0];
let flow = 0;
let last = 0;

function start(target: HTMLElement) {
  if (!g || calm.matches) return;
  if (button !== target) {
    stop();
    const box = target.getBoundingClientRect();
    size = [box.width, box.height];
    edge = edges(box.width, box.height, 4);
    cursor = [box.width / 2, box.height / 2];
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = (box.width + ROOM * 2) * ratio;
    canvas.height = (box.height + ROOM * 2) * ratio;
    canvas.style.width = `${box.width + ROOM * 2}px`;
    canvas.style.height = `${box.height + ROOM * 2}px`;
    canvas.style.left = `${box.left + scrollX - ROOM}px`;
    canvas.style.top = `${box.top + scrollY - ROOM}px`;
    g.setTransform(ratio, 0, 0, ratio, ROOM * ratio, ROOM * ratio);
    document.body.append(canvas);
    button = target;
    target.dataset.live = "";
    last = performance.now();
    requestAnimationFrame(frame);
  }
  over = true;
}

function stop() {
  if (button) delete button.dataset.live;
  button = undefined;
  over = false;
  held = false;
  [spread, pull, burst, flow] = [0, 0, 0, 0];
  canvas.remove();
}

function frame(now: number) {
  if (!button) return;
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  const towards = (value: number, goal: number, speed: number) =>
    value + (goal - value) * (1 - Math.exp(-dt * speed));
  spread = towards(spread, over || held ? 1 : 0, 7);
  pull = towards(pull, held ? 1 : 0, held ? 3.2 : 14);
  burst = Math.max(0, burst - dt * 2.6);
  // Lines drift out, then fall back in while the button is held.
  flow += dt * (0.06 + 0.3 * burst - 0.35 * pull);
  if (!over && !held && spread < 0.01 && burst === 0) return stop();
  if (!("rolling" in document.documentElement.dataset)) draw(now / 1000);
  else g?.clearRect(-ROOM, -ROOM, canvas.width, canvas.height);
  requestAnimationFrame(frame);
}

function draw(t: number) {
  if (!g) return;
  const [w, h] = size;
  const small = clamp(h / 46);
  const reach = (13 + 4 * pull + 7 * burst) * (0.55 + 0.45 * small);
  g.clearRect(-ROOM, -ROOM, w + ROOM * 2, h + ROOM * 2);
  g.strokeStyle = ink;
  g.fillStyle = ink;

  // The button gives way a little where it's pressed, and takes the closest lines with it.
  const dent = Math.min(3, h * 0.07) * pull;
  const give = ({ at, out }: Edge) =>
    dent * Math.exp(-(((at[0] - cursor[0]) / 38) ** 2)) * Math.abs(out[1]);

  for (let line = 0; line < LINES; line++) {
    const far = (((line / LINES + flow) % 1) + 1) % 1;
    const points = edge.map((spot, i): Point => {
      const {
        at: [x, y],
        out,
      } = spot;
      const near = Math.exp(-(((x - cursor[0]) / 46) ** 2) - ((y - cursor[1]) / 60) ** 2);
      const wave = 1 + 0.07 * Math.sin(i * 0.21 + t * 1.4 - far * 5);
      const away = Math.min(
        ROOM - 4,
        far ** CROWD * reach * spread * wave * (0.75 + near * (0.6 - 0.25 * pull)),
      );
      const from = away - give(spot) * (1 - far);
      return [x + out[0] * from, y + out[1] * from];
    });
    g.globalAlpha = FAINT * spread * (1 - far) ** 0.8 * Math.min(1, far * 8) * (1 - burst) ** 2;
    g.lineWidth = 0.9 - 0.35 * far;
    trace(g, points, true);
    g.stroke();
    g.globalAlpha = FAINT * spread * (1 - far) ** 0.6;
    points.forEach(([x, y], i) => {
      const chance = luck(line * 400 + i + 7);
      if (chance < 0.93 - 0.1 * burst) return;
      const bead = chance > 0.985 ? 1.8 : 1.2;
      const [outX, outY] = (edge[i] as Edge).out;
      const flung = Math.sin(burst * Math.PI) * 9 * luck(line * 400 + i);
      g.fillRect(x + outX * flung - bead / 2, y + outY * flung - bead / 2, bead, bead);
    });
  }

  g.globalAlpha = 1;
  trace(
    g,
    edge.map((spot): Point => {
      const {
        at: [x, y],
        out,
      } = spot;
      const back = give(spot) - burst;
      return [x - out[0] * back, y - out[1] * back];
    }),
    true,
  );
  g.fill();
}

const find = (target: EventTarget | null) =>
  target instanceof Element ? (target.closest<HTMLElement>("[data-pull]") ?? undefined) : undefined;

document.addEventListener("pointermove", ({ target, clientX, clientY }) => {
  const found = find(target);
  if (found) {
    start(found);
    const box = found.getBoundingClientRect();
    cursor = [clientX - box.left, clientY - box.top];
  } else if (!held) over = false;
});
document.addEventListener("pointerdown", ({ target, button: which }) => {
  const found = which === 0 && find(target);
  if (!found) return;
  start(found);
  held = found === button;
});
for (const end of ["pointerup", "pointercancel"] as const) {
  document.addEventListener(end, ({ target, pointerType }) => {
    if (!held) return;
    held = false;
    if (end === "pointerup" && find(target) === button) burst = 1;
    if (pointerType === "touch" || find(target) !== button) over = false;
  });
}
document.addEventListener("focusin", ({ target }) => {
  const found = find(target);
  if (found?.matches(":focus-visible")) start(found);
});
document.addEventListener("focusout", () => {
  over = false;
});
document.addEventListener("dragstart", (event) => {
  if (find(event.target)) event.preventDefault();
});
// Moves on once the lines have flown. Keyboard and new-tab clicks go straight through.
document.addEventListener("click", (event) => {
  const link = find(event.target);
  if (!(link instanceof HTMLAnchorElement) || link !== button || event.defaultPrevented) return;
  if (!event.detail || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.target || link.hasAttribute("download")) return;
  event.preventDefault();
  setTimeout(() => location.assign(link.href), LET_GO);
});
addEventListener("resize", stop);
addEventListener("pageshow", stop);
