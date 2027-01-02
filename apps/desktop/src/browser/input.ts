import type { Devtools } from "./devtools.ts";
import { keyPress } from "./keys.ts";
import type { Spot } from "./page-script.ts";

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** Steps of a drag: lists that reorder watch the way, not only where it ends. */
const STEPS = 8;

/**
 * The mouse and keyboard, as the page would get them from a person. `scale` is how much smaller
 * the page is drawn than it thinks it is.
 */
export function createInput(
  { send, on }: Devtools,
  scale: () => number,
  mac = process.platform === "darwin",
) {
  const drawnAt = ({ x, y }: Spot) => ({ x: x * scale(), y: y * scale() });
  const mouse = (type: string, at: Spot, more: Record<string, unknown> = {}) =>
    send("Input.dispatchMouseEvent", { type, ...drawnAt(at), ...more });

  const move = (to: Spot) => mouse("mouseMoved", to);

  async function click(at: Spot, { right = false, double = false } = {}) {
    const button = right ? "right" : "left";
    await move(at);
    for (let clickCount = 1; clickCount <= (double ? 2 : 1); clickCount++) {
      await mouse("mousePressed", at, { button, clickCount });
      await mouse("mouseReleased", at, { button, clickCount });
    }
  }

  async function drag(from: Spot, to: Spot) {
    let carried: unknown;
    const held = { button: "left", buttons: 1, clickCount: 1 };
    const carry = (type: string, at: Spot) =>
      send("Input.dispatchDragEvent", { type, ...drawnAt(at), data: carried });
    const stop = on("Input.dragIntercepted", ({ data }) => {
      carried = data;
    });
    // Otherwise the system starts a drag of its own, with the user's real pointer.
    await send("Input.setInterceptDrags", { enabled: true });
    try {
      await move(from);
      await mouse("mousePressed", from, held);
      let entered = false;
      for (let i = 1; i <= STEPS; i++) {
        const at = {
          x: from.x + ((to.x - from.x) * i) / STEPS,
          y: from.y + ((to.y - from.y) * i) / STEPS,
        };
        if (!carried) await mouse("mouseMoved", at, held);
        else {
          if (!entered) await carry("dragEnter", at);
          entered = true;
          await carry("dragOver", at);
        }
        await wait(16);
      }
      if (carried) {
        if (!entered) await carry("dragEnter", to);
        await carry("dragOver", to);
        await carry("drop", to);
      }
      await mouse("mouseReleased", to, { button: "left", clickCount: 1 });
    } finally {
      stop();
      await send("Input.setInterceptDrags", { enabled: false });
    }
  }

  async function press(name: string) {
    const { commands, ...key } = keyPress(name, mac);
    await send("Input.dispatchKeyEvent", {
      type: key.text ? "keyDown" : "rawKeyDown",
      ...key,
      commands,
    });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...key, text: undefined });
  }

  return {
    move,
    click,
    drag,
    press,
    scroll: (at: Spot, deltaY: number) => mouse("mouseWheel", at, { deltaX: 0, deltaY }),
    /** In place of what's selected. */
    write: (text: string) => (text ? send("Input.insertText", { text }) : press("Backspace")),
  };
}
