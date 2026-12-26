import { clamp, type Point } from "./canvas.ts";

/** The endless scroll button. Ink runs round the loop, and scrolling pushes it along. */
const IDLE = 0.2;
const FLICK = 2.4;
/** Laps per second for each pixel the page moves in a frame. */
const PUSH = 0.045;
const LINE = 1.5;
const THIN = 0.9;
const THICK = 2.9;
const FAINT = 0.45;
const SPOTS = 120;

/** How much ink is at a spot on the loop, from 0 to 1. `heading` goes from -1 (backwards) to 1. */
export function inkAt(spot: number, head: number, heading: number, tail: number): number {
  const lap = (n: number) => ((n % 1) + 1) % 1;
  const trail = (behind: number) => {
    const fade = clamp(1 - behind / tail) ** 1.4;
    // A short round nose, so the front isn't a hard cut.
    return Math.max(fade, clamp(1 - (1 - behind) / 0.05));
  };
  const forward = trail(lap(head - spot)) * Math.max(0, heading);
  return Math.max(forward, trail(lap(spot - head)) * Math.max(0, -heading));
}

const buttons = () => document.querySelectorAll<HTMLElement>("[data-endless]");

export function startInfinity() {
  const path = document.querySelector<SVGPathElement>("[data-endless] path");
  if (!path) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const length = path.getTotalLength();
  const loop = Array.from({ length: SPOTS + 1 }, (_, i): Point => {
    const { x, y } = path.getPointAtLength((i / SPOTS) * length);
    return [x - 10, y - 5];
  });

  let head = 0;
  let speed = 0;
  let heading = 1;
  /** 0 is the plain icon, 1 is running ink. */
  let alive = 0;
  let running = false;
  let last = 0;
  let scrolled = scrollY;

  const isOn = () => document.querySelector("[data-endless]")?.ariaPressed === "true";
  const still = () => calm.matches || "still" in document.documentElement.dataset;

  function paint(button: HTMLElement) {
    const canvas = button.querySelector("canvas");
    const g = canvas?.getContext("2d");
    const { top, bottom } = button.getBoundingClientRect();
    if (!canvas || !g || bottom < 0 || top > innerHeight) return;
    const ratio = Math.min(devicePixelRatio || 1, 3);
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    [canvas.width, canvas.height] = [w * ratio, h * ratio];
    g.setTransform(ratio, 0, 0, ratio, (w * ratio) / 2, (h * ratio) / 2);
    g.strokeStyle = getComputedStyle(button).color;
    g.lineCap = "round";
    const tail = Math.min(0.92, 0.45 + Math.abs(speed) * 0.2);

    const line = (from: number, to: number, extra = 0) => {
      for (let i = from; i < to; i++) {
        const [[x1, y1], [x2, y2]] = [loop[i] as Point, loop[i + 1] as Point];
        const ink = inkAt(i / SPOTS, head, heading, tail);
        g.lineWidth = LINE + (THIN + (THICK - THIN) * ink - LINE) * alive + extra;
        g.globalAlpha = extra ? 1 : 1 + (FAINT + (1 - FAINT) * ink - 1) * alive;
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
      }
    };
    line(0, SPOTS);
    // The strand through the middle goes over the other one, with a little air around it.
    const [from, to] = [SPOTS * 0.5 - 7, SPOTS * 0.5 + 7];
    g.lineCap = "butt";
    g.globalCompositeOperation = "destination-out";
    line(from, to, 2 * alive);
    g.globalCompositeOperation = "source-over";
    g.lineCap = "round";
    line(from - 1, to + 1);
  }

  function frame(now: number) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    // Going round the page jumps back to its top, which isn't a scroll.
    const moved = Math.abs(scrollY - scrolled) > innerHeight ? 0 : scrollY - scrolled;
    scrolled = scrollY;
    const on = isOn() && !still();
    const ease = (by: number) => 1 - Math.exp(-dt * by);
    const push = on ? Math.max(-3, Math.min(3, moved * PUSH)) : 0;
    const goal = push + (on ? IDLE * Math.sign(push || heading) : 0);
    speed += (goal - speed) * ease(Math.abs(goal) > Math.abs(speed) ? 9 : 2.2);
    heading += (Math.sign(speed || 1) - heading) * ease(10);
    head = (((head + speed * dt) % 1) + 1) % 1;
    const awake = on || Math.abs(speed) > 0.35;
    alive += ((awake ? 1 : 0) - alive) * ease(awake ? 9 : 5);

    if (!awake && alive < 0.02) {
      running = false;
      alive = 0;
      for (const button of buttons()) button.removeAttribute("data-running");
      return;
    }
    for (const button of buttons()) {
      button.setAttribute("data-running", "");
      paint(button);
    }
    requestAnimationFrame(frame);
  }

  const run = () => {
    if (running || calm.matches) return;
    running = true;
    last = performance.now();
    scrolled = scrollY;
    requestAnimationFrame(frame);
  };
  const flick = () => {
    if (still()) return;
    speed = FLICK * (Math.sign(heading) || 1);
    run();
  };

  document.addEventListener("pointerover", ({ target, relatedTarget, pointerType }) => {
    const button = target instanceof Element && target.closest("[data-endless]");
    if (!button || pointerType === "touch") return;
    if (!(relatedTarget instanceof Node && button.contains(relatedTarget))) flick();
  });
  const pressed = new MutationObserver(flick);
  for (const button of buttons()) pressed.observe(button, { attributeFilter: ["aria-pressed"] });
  new MutationObserver(() => isOn() && !still() && run()).observe(document.documentElement, {
    attributeFilter: ["data-still"],
  });
  if (isOn() && !still()) run();
}
