import { drum } from "./logo.ts";

/** Button words roll like the logo, each letter on a small drum of its own, starting at the cursor. */
const LASTS = 1.2;
/** Seconds before a letter this many pixels away starts. */
const DELAY = 0.0032;
const EVERY = 7000;
const SHUTTER = 1 / 48;
const STEPS = 9;
const TURNS = 2 / 3;

interface Letter {
  text: string;
  /** The middle of the letter, and its baseline, inside the button. */
  x: number;
  base: number;
}

interface Roll {
  button: HTMLElement;
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  letters: Letter[];
  font: string;
  color: string;
  size: [w: number, h: number];
  from: number;
  began: number;
}

/** A letter's place on its drum: its height above the middle, and how squashed it looks there. */
export function onDrum(turned: number, radius: number): { y: number; tall: number } | undefined {
  const angle = turned / radius;
  if (Math.abs(angle) >= Math.PI / 2) return undefined;
  return { y: radius * Math.sin(angle), tall: Math.cos(angle) };
}

function readLetters(button: HTMLElement, g: CanvasRenderingContext2D): Letter[] {
  const box = button.getBoundingClientRect();
  const words = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const letters: Letter[] = [];
  const ascent = g.measureText("D").fontBoundingBoxAscent;
  while (words.nextNode()) {
    const node = words.currentNode as Text;
    [...node.data].forEach((text, i) => {
      if (!text.trim()) return;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const at = range.getBoundingClientRect();
      if (!at.width) return;
      letters.push({ text, x: at.left + at.width / 2 - box.left, base: at.top + ascent - box.top });
    });
  }
  return letters;
}

const page = () => document.documentElement.dataset;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const rolls = new Map<HTMLElement, Roll>();

function roll(button: HTMLElement, from: number) {
  if (calm() || rolls.has(button) || "rolling" in page()) return;
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  if (!g) return;
  const box = button.getBoundingClientRect();
  const { font, color } = getComputedStyle(button);
  g.font = font;
  const letters = readLetters(button, g);
  const ratio = Math.min(devicePixelRatio || 1, 2);
  [canvas.width, canvas.height] = [box.width * ratio, box.height * ratio];
  canvas.ariaHidden = "true";
  canvas.style.cssText = `position:absolute;z-index:1;pointer-events:none;width:${box.width}px;height:${box.height}px;left:${box.left + scrollX}px;top:${box.top + scrollY}px`;
  document.body.append(canvas);
  button.dataset.turning = "";
  rolls.set(button, {
    button,
    canvas,
    g,
    letters,
    font,
    color,
    size: [box.width, box.height],
    from,
    began: performance.now(),
  });
  if (rolls.size === 1) requestAnimationFrame(frame);
}

function stop({ button, canvas }: Roll) {
  delete button.dataset.turning;
  canvas.remove();
  rolls.delete(button);
}

/** Returns whether any letter still turns. */
function paint({ canvas, g, letters, font, color, size: [w, h], from, began }: Roll, now: number) {
  const ratio = canvas.width / w;
  const middle = h / 2;
  const radius = h * 0.55;
  // A quarter turn apart, so the next letter is edge-on, and hidden, when the drum stops.
  const apart = (radius * Math.PI) / 2;
  let turning = false;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.globalCompositeOperation = "lighter";
  g.font = font;
  g.fillStyle = color;
  g.textAlign = "center";
  for (const { text, x, base } of letters) {
    const s = (now - began) / 1000 - Math.abs(x - from) * DELAY;
    if (s < LASTS) turning = true;
    const steps = s <= 0 || s >= LASTS ? 1 : STEPS;
    g.globalAlpha = 1 / steps;
    for (let step = 0; step < steps; step++) {
      const { at } = drum(s >= LASTS ? 99 : s - (SHUTTER * step) / steps, apart * TURNS);
      for (let pass = -1; pass <= 3; pass++) {
        const place = onDrum(at - pass * apart, radius);
        if (!place) continue;
        const y = (middle + place.y) * ratio;
        g.setTransform(ratio, 0, 0, ratio * place.tall, x * ratio, y);
        g.fillText(text, 0, base - middle);
      }
    }
  }
  return turning;
}

function frame(now: number) {
  for (const one of [...rolls.values()]) {
    // The page bends copies of the button while it scrolls, and those hold still.
    if ("rolling" in page() || !one.button.isConnected || !paint(one, now)) stop(one);
  }
  if (rolls.size) requestAnimationFrame(frame);
}

const stopAll = () => {
  for (const one of [...rolls.values()]) stop(one);
};

export function startLetters() {
  document.addEventListener("pointerover", ({ target, relatedTarget, clientX, pointerType }) => {
    const button = target instanceof Element && target.closest<HTMLElement>("[data-pull]");
    if (!button || pointerType === "touch") return;
    if (relatedTarget instanceof Node && button.contains(relatedTarget)) return;
    roll(button, clientX - button.getBoundingClientRect().left);
  });
  const all = () => {
    if (document.hidden || "still" in page()) return;
    for (const button of document.querySelectorAll<HTMLElement>("[data-pull]")) {
      if (button.closest("header, [data-strips]") || button.matches(":hover")) continue;
      const { top, bottom } = button.getBoundingClientRect();
      if (top >= 0 && bottom <= innerHeight) roll(button, 0);
    }
  };
  document.fonts.ready.then(() => {
    setTimeout(all, "intro" in page() ? 2600 : 1400);
    setInterval(all, EVERY);
  });
  addEventListener("resize", stopAll);
  addEventListener("pageshow", stopAll);
  new MutationObserver(stopAll).observe(document.documentElement, {
    attributeFilter: ["data-theme"],
  });
}
