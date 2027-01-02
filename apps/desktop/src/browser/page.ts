import { type BrowserCommand, isLocalUrl } from "@nok/contracts";
import type { Devtools, Frame } from "./devtools.ts";
import {
  FRAME_MARK,
  type PageAnswers,
  type PageTask,
  pageScript,
  type Spot,
} from "./page-script.ts";

type Sites = Pick<BrowserCommand, "origin" | "frames">;

const MAX_TEXT = 20_000;
const DRAWN_MS = 500;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Which frame each number of the last reading is in. */
export interface Numbers {
  frame: Frame;
  start: number;
  count: number;
}

const BORDER = `function () {
  const box = this.getBoundingClientRect();
  const style = getComputedStyle(this);
  return {
    x: box.left + this.clientLeft + parseFloat(style.paddingLeft),
    y: box.top + this.clientTop + parseFloat(style.paddingTop),
  };
}`;
const PLACE = "function () { return (globalThis.nokFrames ?? []).indexOf(this); }";

/** Reads a page and everything in it that may be read, and finds things on it again. */
export function createReader(tools: Devtools) {
  let numbers: Numbers[] = [];

  async function inFrame<K extends PageTask["kind"]>(
    frame: Frame,
    task: Extract<PageTask, { kind: K }>,
  ): Promise<PageAnswers[K]> {
    const expected = frame.inline ? null : frame.origin;
    const args = [task, expected, FRAME_MARK].map((a) => JSON.stringify(a)).join(", ");
    // Errors come back as values, so the page's own can't be taken for ours.
    const { value } = await tools.evaluate(
      frame,
      `(() => { try { return { ok: (${pageScript})(${args}) }; } catch (e) { return { failed: e.message }; } })()`,
    );
    const answer = value as { ok?: PageAnswers[K]; failed?: string };
    if (answer.failed !== undefined) throw new Error(answer.failed);
    return answer.ok as PageAnswers[K];
  }

  /** The frames an agent may use: the page's own site, this computer's, and the ones allowed. */
  async function usable({ origin, frames }: Sites) {
    const all = await tools.frames();
    const may = (f: Frame): boolean =>
      (f.parent === null || may(f.parent)) &&
      (f.origin === origin ||
        frames === "all" ||
        frames.includes(f.origin) ||
        isLocalUrl(f.origin));
    if (all[0]?.origin !== origin) throw new Error("The page moved to another site.");
    return { all, may };
  }

  async function read(command: Sites): Promise<string> {
    const { all, may } = await usable(command);
    const next: Numbers[] = [];
    let total = 0;

    const linesOf = async (frame: Frame): Promise<string[]> => {
      const { lines, count } = await inFrame(frame, { kind: "read", start: total });
      next.push({ frame, start: total, count });
      total += count;
      const inside = new Map<number, string[]>();
      for (const child of all.filter((f) => f.parent === frame)) {
        const place = await tools
          .holder(child)
          .then((id) => (id ? tools.callOn<number>(id, child.outer, PLACE) : -1))
          .catch(() => -1);
        if (place < 0) continue;
        inside.set(
          place,
          may(child)
            ? await linesOf(child).then(
                (found) => ["(embedded:", ...found, ")"],
                () => ["(embedded: couldn't be read)"],
              )
            : [`(embedded from ${child.origin}, not read: nok_browser_read with site asks for it)`],
        );
      }
      return lines.flatMap((line) =>
        line.startsWith(FRAME_MARK) ? (inside.get(Number(line.slice(1))) ?? []) : [line],
      );
    };

    const page = all[0] as Frame;
    const text = (await linesOf(page)).join("\n");
    numbers = next;
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n… the rest is cut off` : text;
  }

  /** The frame a number is in, as it is now, and the number within it. */
  async function locate(ref: number, command: Sites) {
    const { all, may } = await usable(command);
    const known = numbers.find((n) => ref > n.start && ref <= n.start + n.count);
    const frame = all.find((f) => f.id === known?.frame.id);
    if (!known || !frame || !may(frame)) {
      throw new Error(`Nothing on the page is [${ref}] now. Read it again.`);
    }
    return { frame, ref: ref - known.start };
  }

  /** From a frame's own window to the whole page's. */
  async function onPage(frame: Frame, spot: Spot): Promise<Spot> {
    if (!frame.parent) return spot;
    const id = await tools.holder(frame);
    const corner = id && (await tools.callOn<Spot>(id, frame.outer, BORDER));
    if (!corner) throw new Error("The page changed. Read it again.");
    return onPage(frame.parent, { x: corner.x + spot.x, y: corner.y + spot.y });
  }

  /**
   * Waits until the page is on the screen as it is now. Before that, a click goes to an embedded
   * frame that was in that place. A hidden page draws nothing, hence the limit.
   */
  async function drawn(frame: Frame) {
    const frames = tools.evaluate(
      frame,
      "new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(1))))",
    );
    await Promise.race([frames.catch(() => {}), wait(DRAWN_MS)]);
  }

  async function spotOf(
    wanted: number,
    command: Sites,
    { scroll = true, orClick = false } = {},
  ): Promise<Spot | null> {
    const { frame, ref } = await locate(wanted, command);
    const spot = await inFrame(frame, { kind: "spot", ref, scroll, orClick });
    if (spot?.moved) {
      await drawn(frame);
      return spotOf(wanted, command, { scroll: false, orClick });
    }
    return spot && onPage(frame, spot);
  }

  async function has(text: string, command: Sites) {
    const { all, may } = await usable(command);
    for (const frame of all.filter(may)) {
      if (await inFrame(frame, { kind: "has", text }).catch(() => false)) return true;
    }
    return false;
  }

  return {
    read,
    spotOf,
    has,
    async fill(wanted: number, text: string, command: Sites) {
      const { frame, ref } = await locate(wanted, command);
      return inFrame(frame, { kind: "fill", ref, text });
    },
    async focus(wanted: number, command: Sites) {
      const { frame, ref } = await locate(wanted, command);
      await inFrame(frame, { kind: "focus", ref });
    },
    /** The element itself, for commands that take one. */
    async handle(wanted: number, command: Sites) {
      const { frame, ref } = await locate(wanted, command);
      const { objectId } = await tools.evaluate(frame, `nokRefs[${ref - 1}]`, false);
      return { objectId, session: frame.session };
    },
    /** From the window of a connection's outermost frame to the whole page's. */
    async fromSession(session: string | undefined, spot: Spot): Promise<Spot> {
      const frame = (await tools.frames()).find((f) => f.session === session);
      return frame ? onPage(frame, spot) : spot;
    },
    async viewport() {
      const [page] = await tools.frames();
      return inFrame(page as Frame, { kind: "size" });
    },
    /** For the user's own pointing, never an agent's. */
    async evaluate<T>(expression: string): Promise<T> {
      const [page] = await tools.frames();
      return (await tools.evaluate(page as Frame, expression)).value as T;
    },
    async size(command: Sites) {
      const { all } = await usable(command);
      return inFrame(all[0] as Frame, { kind: "size" });
    },
  };
}

export type Reader = ReturnType<typeof createReader>;
