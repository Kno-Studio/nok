import { clamp, type Pointer, smooth } from "./canvas.ts";

/** How far outside a drawing, in pixels, the cursor still pulls on it. */
const REACH = 180;

let cursor: { x: number; y: number } | undefined;

document.addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
  if (pointerType !== "touch") cursor = { x: clientX, y: clientY };
});
document.documentElement.addEventListener("pointerleave", () => {
  cursor = undefined;
});

/** Eases `pointer` towards the cursor, measured from whichever canvas is closest to it. */
export function follow(pointer: Pointer, canvases: HTMLCanvasElement[], dt: number) {
  let [near, x, y] = [0, pointer.x, pointer.y];
  for (const canvas of cursor ? canvases : []) {
    if (!cursor) break;
    const box = canvas.getBoundingClientRect();
    const [left, top] = [cursor.x - box.left, cursor.y - box.top];
    const away = Math.hypot(
      Math.max(-left, 0, left - box.width),
      Math.max(-top, 0, top - box.height),
    );
    const closeness = smooth(clamp(1 - away / REACH));
    if (closeness > near) [near, x, y] = [closeness, left, top];
  }

  // Nothing to glide from yet, so start where the cursor is.
  if (pointer.near < 0.01) [pointer.x, pointer.y] = [x, y];
  const ease = 1 - Math.exp(-dt * 6);
  pointer.x += (x - pointer.x) * ease;
  pointer.y += (y - pointer.y) * ease;
  pointer.near += (near - pointer.near) * (1 - Math.exp(-dt * 4));
}
