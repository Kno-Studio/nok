import { MARK, siteDarkColors, toCss } from "@nok/tokens";
import {
  coming,
  covering,
  FADE,
  filled,
  IN,
  LANDED,
  landing,
  leaving,
  melted,
  OUT,
  pictured,
  REST,
  type Rect,
  strength,
} from "./motion.ts";

/** What window.ts sends once the app can be seen. */
export interface Ready {
  picture: string;
  window: Rect;
}

/** How long a film camera's shutter stays open. Long, as the logo moves slowly. */
const SHUTTER = 1 / 24;
const STEPS = 51;
/** The logo at rest, as a part of the screen's shorter side. */
const RESTS = 0.17;
/** A circle this wide, on the logo's 80 by 80 grid, fits inside its middle. */
const SOLID = 17;
/** Large screens get a softer drawing rather than a slower one. */
const PIXELS = 6e6;
/** It leaves by itself if the app never says it's ready. */
const PATIENCE = 8;

const canvas = document.querySelector("canvas");
const g = canvas?.getContext("2d");
const print = document.createElement("canvas");
const p = print.getContext("2d");
if (canvas && g && p) play(canvas, g, p);
else close();

/** Moves the app's picture from the whole screen to the window. */
function lander(image: HTMLImageElement, to: Rect) {
  const from = covering(to, { width: innerWidth, height: innerHeight });
  image.style.width = `${to.width}px`;
  image.style.height = `${to.height}px`;
  image.hidden = false;
  return (t: number) => {
    const part = landing(t);
    const mix = (a: number, b: number) => a + (b - a) * part;
    const scale = mix(from.width, to.width) / to.width;
    image.style.transform = `translate(${mix(from.x, to.x)}px, ${mix(from.y, to.y)}px) scale(${scale})`;
    image.style.opacity = String(pictured(t));
  };
}

function play(canvas: HTMLCanvasElement, g: CanvasRenderingContext2D, p: CanvasRenderingContext2D) {
  const [ink, black] = [toCss(siteDarkColors.ink), toCss(siteDarkColors.paper)];
  const logo = new Path2D();
  logo.addPath(new Path2D(MARK), new DOMMatrix().translate(-60, -60));
  const ratio = Math.min(devicePixelRatio, Math.sqrt(PIXELS / (innerWidth * innerHeight)));
  const [w, h] = [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)];
  [canvas.width, canvas.height, print.width, print.height] = [w, h, w, h];
  const small = (Math.min(w, h) * RESTS) / 80;
  const large = Math.hypot(w, h) / 2 / SOLID;
  // Growing by the same factor each moment is what coming closer looks like.
  const scale = (size: number) => small * (large / small) ** size;

  /** The logo with motion blur, on its own sheet. */
  const develop = (sizeAt: (t: number) => number, t: number) => {
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.globalCompositeOperation = "source-over";
    p.clearRect(0, 0, w, h);
    p.globalCompositeOperation = "lighter";
    p.fillStyle = "white";
    const steps = sizeAt(t) === sizeAt(t - SHUTTER) ? 1 : STEPS;
    p.globalAlpha = 1 / steps;
    for (let i = 0; i < steps; i++) {
      const s = scale(sizeAt(Math.max(0, t - (SHUTTER * i) / steps)));
      p.setTransform(s, 0, 0, s, w / 2, h / 2);
      p.fill(logo);
    }
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.globalAlpha = 1;
    p.globalCompositeOperation = "source-in";
    p.fillStyle = ink;
    p.fillRect(0, 0, w, h);
  };

  const fill = () => {
    g.globalAlpha = 1;
    g.globalCompositeOperation = "copy";
    g.fillStyle = black;
    g.fillRect(0, 0, w, h);
  };

  const come = (t: number) => {
    develop(coming, t);
    fill();
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = strength(t);
    g.drawImage(print, 0, 0);
    canvas.style.opacity = String(filled(t));
    // window.ts waits for this title.
    if (filled(t) === 1) document.title = "covered";
  };

  const leave = (t: number) => {
    develop(leaving, t);
    fill();
    // Cuts the logo out of the black, then puts back what's left of its ink.
    g.globalCompositeOperation = "destination-out";
    g.drawImage(print, 0, 0);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 1 - melted(t);
    g.drawImage(print, 0, 0);
  };

  let ready = false;
  let land = (_: number) => {};
  addEventListener("ready", async (event) => {
    const { picture, window } = (event as CustomEvent<Ready>).detail;
    const image = document.querySelector("img");
    if (image) {
      image.src = picture;
      await image.decode().catch(() => {});
      land = lander(image, window);
      land(0);
    }
    ready = true;
  });

  let t = 0;
  let left = 0;
  let last = 0;
  const frame = (now: number) => {
    // A slow frame while the app starts pauses the logo instead of skipping ahead.
    const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 0;
    last = now;
    t += dt;
    if (left > 0 || (t >= IN + REST && ready) || t > PATIENCE) {
      left += dt;
      if (left >= LANDED + FADE) return close();
      if (left < OUT) leave(left);
      else canvas.hidden = true;
      land(left);
    } else if (t < IN + 2 * SHUTTER) come(t);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
