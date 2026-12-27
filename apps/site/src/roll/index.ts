import { clearCopies, setCopying } from "../figures/copies.ts";
import { holdFilms } from "../figures/film.ts";
import { blockTransform } from "./geometry.ts";
import { type Glide, portion, step } from "./glide.ts";
import { endless } from "./loop.ts";
import { strips } from "./strips.ts";

/** Shorter blocks look fine tilted, and need no copies. */
const TALL = 60;
/** Pixels per 1/60 s at which the curve is fullest. */
const FAST = 52;
/** How much of the way to its goal the curve goes in 1/60 s. */
const RISE = 0.28;
const FALL = 0.25;
const EDGE_BLUR = 5;
const MIDDLE_BLUR = 1.6;
/** An even blur hides more than a smear, so it needs less. */
const EVEN = 0.7;

interface Piece {
  element: HTMLElement;
  top: number;
  left: number;
  height: number;
}

const root = document.documentElement;
const moving = matchMedia("(prefers-reduced-motion: no-preference)");
/** Phones and tablets stay flat, and only blur. */
const touch = matchMedia("(pointer: coarse)");
let pieces: Piece[] = [];
let strength = 0;
let last = scrollY;
let rolling = false;
let lastTime = 0;
/** Wheel movement still to come. */
const glide: Glide = { left: 0, speed: 0 };
/** The part of a pixel a browser that scrolls in whole ones left over. */
let spare = 0;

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
  if (touch.matches || !moving.matches) return;
  const made = blocks.flatMap((block) => {
    if (block.tagName === "DETAILS" || block.offsetHeight <= TALL) return [block];
    block.dataset.rolled = "";
    return strips(block);
  });
  pieces = made.map(measure).filter(({ height }) => height > 0);
}

// Only Chromium can smear in one direction here. Other phones blur evenly, and other computers just curve.
const smear = "userAgentData" in navigator ? addSmear() : touch.matches ? addBlur() : undefined;

function addLayers() {
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="smear smear-light"></div><div class="smear top-0"></div><div class="smear bottom-0 rotate-180"></div>`,
  );
  return [...document.querySelectorAll<HTMLElement>(".smear")];
}

function addSmear() {
  const filter = (id: string) =>
    `<filter id="${id}" x="0" y="0" width="1" height="1"><feGaussianBlur stdDeviation="0 0" edgeMode="duplicate"/></filter>`;
  document.body.insertAdjacentHTML(
    "beforeend",
    `<svg width="0" height="0" aria-hidden="true" style="position:absolute">${filter("smear")}${filter("smear-light")}</svg>`,
  );
  addLayers();
  const [edges, middle] = document.querySelectorAll("#smear > *, #smear-light > *");
  return (amount: number) => {
    edges?.setAttribute("stdDeviation", `0 ${(amount * EDGE_BLUR).toFixed(1)}`);
    middle?.setAttribute("stdDeviation", `0 ${(amount * MIDDLE_BLUR).toFixed(1)}`);
  };
}

function addBlur() {
  const layers = addLayers();
  return (amount: number) => {
    for (const layer of layers) {
      const most = layer.classList.contains("smear-light") ? MIDDLE_BLUR : EDGE_BLUR;
      const blur = `blur(${(amount * most * EVEN).toFixed(1)}px)`;
      layer.style.setProperty("-webkit-backdrop-filter", blur);
      layer.style.setProperty("backdrop-filter", blur);
    }
  };
}

/** Back to the plain page: flat, sharp and easy to select. */
function settle() {
  stop();
  rolling = false;
  strength = 0;
  setCopying(false);
  holdFilms(false);
  delete root.dataset.rolling;
  for (const { element } of pieces) element.style.transform = "";
}

function follow(seconds: number) {
  if (!glide.left && !glide.speed) return;
  const move = step(glide, seconds) + spare;
  const before = scrollY;
  scrollTo({ top: before + move, behavior: "instant" });
  spare = move - (scrollY - before);
  // The top or bottom of the page.
  if (Math.abs(spare) > 1) stop();
}

function stop() {
  glide.left = 0;
  glide.speed = 0;
  spare = 0;
}

function frame(now: number) {
  if (!rolling) return;
  const seconds = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
  lastTime = now;
  follow(seconds);
  const speed = Math.abs(scrollY - last) / (seconds * 60);
  last = scrollY;
  const goal = Math.min(1, speed / FAST);
  strength += (goal - strength) * portion(goal > strength ? RISE : FALL, seconds);
  if (strength < 0.012 && speed < 1 && !glide.left) return settle();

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
for (const query of [moving, touch]) query.addEventListener("change", setUp);
function start() {
  if (rolling || !moving.matches || (touch.matches && !smear)) return;
  rolling = true;
  lastTime = performance.now() - 1000 / 60;
  root.dataset.rolling = "";
  // Moving copies are costly to redraw. A flat page has none.
  holdFilms(!touch.matches);
  setCopying(!touch.matches);
  requestAnimationFrame(frame);
}
addEventListener("scroll", start, { passive: true });
// Browsers scroll ahead of scripts, which shakes the edges, where the curve is strongest.
// Scrolling from the frame itself moves the page and the curve together.
addEventListener(
  "wheel",
  (event) => {
    const { deltaX, deltaY, deltaMode, ctrlKey, shiftKey, cancelable } = event;
    if (touch.matches || !moving.matches || ctrlKey || shiftKey || !cancelable) return;
    if (Math.abs(deltaX) > Math.abs(deltaY)) return;
    event.preventDefault();
    glide.left += deltaY * ([1, 16, innerHeight][deltaMode] ?? 1);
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
