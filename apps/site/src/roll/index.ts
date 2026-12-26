import { clearCopies, setCopying } from "../figures/copies.ts";
import { holdFilms } from "../figures/film.ts";
import { blockTransform } from "./geometry.ts";
import { endless } from "./loop.ts";
import { strips } from "./strips.ts";

/** Off, scrolling only blurs. */
const CURVED: boolean = true;
/** Shorter blocks look fine tilted, and need no copies. */
const TALL = 60;
/** Pixels per frame at which the curve is fullest. */
const FAST = 26;
const EDGE_BLUR = 5;
const MIDDLE_BLUR = 1.6;

interface Piece {
  element: HTMLElement;
  top: number;
  left: number;
  height: number;
}

const root = document.documentElement;
const moving = matchMedia("(prefers-reduced-motion: no-preference)");
let pieces: Piece[] = [];
let strength = 0;
let last = scrollY;
let rolling = false;
/** Wheel movement waiting for the next frame. */
let wheeled = 0;

const measure = (element: HTMLElement): Piece => {
  const box = element.getBoundingClientRect();
  return {
    element,
    top: box.top + scrollY,
    left: box.left - root.clientWidth / 2,
    height: box.height,
  };
};

function setUp() {
  settle();
  clearCopies();
  for (const layer of document.querySelectorAll("[data-strips]")) layer.remove();
  const blocks = [...document.querySelectorAll<HTMLElement>("[data-roll]")];
  for (const block of blocks) delete block.dataset.rolled;
  pieces = [];
  if (!CURVED || !moving.matches) return;
  const made = blocks.flatMap((block) => {
    if (block.tagName === "DETAILS" || block.offsetHeight <= TALL) return [block];
    block.dataset.rolled = "";
    return strips(block);
  });
  pieces = made.map(measure).filter(({ height }) => height > 0);
}

// Only Chromium can smear in one direction here. Other browsers get the curve without it.
const smear = "userAgentData" in navigator ? addSmear() : undefined;

function addSmear() {
  const filter = (id: string) =>
    `<filter id="${id}" x="0" y="0" width="1" height="1"><feGaussianBlur stdDeviation="0 0" edgeMode="duplicate"/></filter>`;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<svg width="0" height="0" aria-hidden="true" style="position:absolute">${filter("smear")}${filter("smear-light")}</svg><div class="smear smear-light"></div><div class="smear top-0"></div><div class="smear bottom-0 rotate-180"></div>`,
  );
  const [edges, middle] = document.querySelectorAll("#smear > *, #smear-light > *");
  return (amount: number) => {
    edges?.setAttribute("stdDeviation", `0 ${(amount * EDGE_BLUR).toFixed(1)}`);
    middle?.setAttribute("stdDeviation", `0 ${(amount * MIDDLE_BLUR).toFixed(1)}`);
  };
}

/** Back to the plain page: flat, sharp and easy to select. */
function settle() {
  rolling = false;
  strength = 0;
  setCopying(false);
  holdFilms(false);
  delete root.dataset.rolling;
  for (const { element } of pieces) element.style.transform = "";
}

function frame() {
  if (!rolling) return;
  if (wheeled) scrollTo({ top: scrollY + wheeled, behavior: "instant" });
  wheeled = 0;
  const speed = Math.abs(scrollY - last);
  last = scrollY;
  const goal = Math.min(1, speed / FAST);
  strength += (goal - strength) * (goal > strength ? 0.16 : 0.09);
  if (strength < 0.012 && speed < 1) return settle();

  const windowHeight = innerHeight;
  for (const { element, top: pageTop, left, height } of pieces) {
    const top = pageTop - scrollY - windowHeight / 2;
    if (top > windowHeight || top + height < -windowHeight) continue;
    element.style.transform = blockTransform({ top, left, height }, windowHeight, strength);
  }
  smear?.(strength);
  requestAnimationFrame(frame);
}

let waiting = 0;
const later = () => {
  clearTimeout(waiting);
  waiting = window.setTimeout(() => (rolling ? later() : setUp()), 120);
};
// Opening a question moves everything under it.
new ResizeObserver(later).observe(document.body);
// A phone's address bar changes the height all the time, and only the width moves anything.
let width = root.clientWidth;
addEventListener("resize", () => {
  if (width === root.clientWidth) return;
  width = root.clientWidth;
  later();
});
moving.addEventListener("change", setUp);
function start() {
  if (rolling || !moving.matches || !(CURVED || smear)) return;
  rolling = true;
  root.dataset.rolling = "";
  // Moving copies are costly to redraw. A flat page has none.
  holdFilms(CURVED);
  setCopying(CURVED);
  requestAnimationFrame(frame);
}
addEventListener("scroll", start, { passive: true });
// Browsers scroll ahead of scripts, which shakes the edges, where the curve is strongest.
// Scrolling from the frame itself moves the page and the curve together.
addEventListener(
  "wheel",
  (event) => {
    const { deltaX, deltaY, deltaMode, ctrlKey, shiftKey, cancelable } = event;
    if (!CURVED || !moving.matches || ctrlKey || shiftKey || !cancelable) return;
    if (Math.abs(deltaX) > Math.abs(deltaY)) return;
    event.preventDefault();
    wheeled += deltaY * ([1, 16, innerHeight][deltaMode] ?? 1);
    start();
  },
  { passive: false },
);
document.fonts.ready.then(() =>
  endless({
    changed: setUp,
    moved: (by) => {
      last -= by;
    },
  }),
);
