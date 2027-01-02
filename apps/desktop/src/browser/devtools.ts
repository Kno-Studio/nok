import type { WebContents } from "electron";

/** One document of a page: the page itself, or something embedded in it. */
export interface Frame {
  id: string;
  /** Embedded sites run in a process of their own, which has its own connection. */
  session?: string;
  /** The connection the frame around it is on. */
  outer?: string;
  parent: Frame | null;
  origin: string;
  /** Written by the page around it, so it has no site of its own. */
  inline: boolean;
}

interface FrameTree {
  frame: { id: string; url: string; securityOrigin: string };
  childFrames?: FrameTree[];
}

type Params = Record<string, unknown>;
type Listener = (params: Params, session?: string) => void;

/** Work in the page happens in a world of its own, which the page's scripts can't reach. */
const WORLD = "nok";

const originOf = (url: string) => (URL.canParse(url) ? new URL(url).origin : "null");

/** Chromium's own debugging connection to one page and everything embedded in it. */
export function createDevtools(page: WebContents) {
  const cdp = page.debugger;
  const sessions = new Map<string, { frameId: string; outer?: string }>();
  const listeners = new Map<string, Set<Listener>>();
  /** What embedded sites need to be told too, as each connects. */
  const everywhere = new Map<string, Params>();
  let ready: Promise<void> | undefined;

  const send = <T = Params>(method: string, params: Params = {}, session?: string): Promise<T> =>
    (session
      ? cdp.sendCommand(method, params, session)
      : cdp.sendCommand(method, params)) as Promise<T>;

  const on = (method: string, listener: Listener) => {
    const all = listeners.get(method) ?? new Set();
    listeners.set(method, all.add(listener));
    return () => {
      all.delete(listener);
    };
  };

  async function prepare(session?: string) {
    await send("Page.enable", {}, session);
    await send(
      "Target.setAutoAttach",
      { autoAttach: true, waitForDebuggerOnStart: false, flatten: true },
      session,
    );
    for (const [method, params] of everywhere) await send(method, params, session);
    if (!session) await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  }

  cdp.on("message", (_event, method: string, params: Params, session: string) => {
    for (const listener of listeners.get(method) ?? []) listener(params, session || undefined);
  });
  cdp.on("detach", () => {
    ready = undefined;
    sessions.clear();
  });
  on("Target.attachedToTarget", ({ sessionId, targetInfo }, outer) => {
    const target = targetInfo as { type: string; targetId: string };
    if (target.type !== "iframe") return;
    sessions.set(sessionId as string, { frameId: target.targetId, outer });
    // It may be gone already.
    prepare(sessionId as string).catch(() => {});
  });
  on("Target.detachedFromTarget", ({ sessionId }) => {
    sessions.delete(sessionId as string);
  });

  function connect(): Promise<void> {
    if (!cdp.isAttached()) {
      cdp.attach("1.3");
      ready = undefined;
    }
    ready ??= prepare();
    return ready;
  }

  /** Tells the page and all that's embedded in it, now and later. */
  async function tellAll(method: string, params: Params) {
    everywhere.set(method, params);
    await connect();
    const told = [undefined, ...sessions.keys()].map((session) => send(method, params, session));
    await Promise.allSettled(told);
  }

  /** The page first, then what's embedded, each after the frame around it. */
  async function frames(): Promise<Frame[]> {
    await connect();
    const found: Frame[] = [];
    const walk = ({ frame, childFrames = [] }: FrameTree, parent: Frame | null, at: Params) => {
      const inline = frame.url.startsWith("about:") || frame.url === "";
      const made: Frame = {
        id: frame.id,
        session: at.session as string | undefined,
        outer: at.outer as string | undefined,
        parent,
        origin: inline && parent ? parent.origin : originOf(frame.securityOrigin || frame.url),
        inline: inline && parent !== null,
      };
      found.push(made);
      for (const child of childFrames)
        walk(child, made, { session: at.session, outer: at.session });
    };
    const { frameTree } = await send<{ frameTree: FrameTree }>("Page.getFrameTree");
    walk(frameTree, null, {});
    const left = new Map(sessions);
    for (let added = -1; added !== 0; ) {
      added = 0;
      for (const [session, { outer }] of left) {
        const around = found.filter((f) => f.session === outer);
        if (around.length === 0) continue;
        left.delete(session);
        added++;
        const tree = await send<{ frameTree: FrameTree & { frame: { parentId?: string } } }>(
          "Page.getFrameTree",
          {},
          session,
        ).catch(() => null);
        if (!tree) continue;
        const { parentId } = tree.frameTree.frame;
        const parent = around.find((f) => f.id === parentId) ?? around[0] ?? null;
        walk(tree.frameTree, parent, { session, outer });
      }
    }
    return found;
  }

  async function world(frame: Frame): Promise<number> {
    const { executionContextId } = await send<{ executionContextId: number }>(
      "Page.createIsolatedWorld",
      { frameId: frame.id, worldName: WORLD },
      frame.session,
    );
    return executionContextId;
  }

  interface Evaluated {
    result: { value?: unknown; objectId?: string };
    exceptionDetails?: { exception?: { description?: string }; text: string };
  }
  async function evaluate(frame: Frame, expression: string, byValue = true) {
    const { result, exceptionDetails } = await send<Evaluated>(
      "Runtime.evaluate",
      {
        expression,
        contextId: await world(frame),
        returnByValue: byValue,
        userGesture: true,
        awaitPromise: true,
      },
      frame.session,
    );
    if (exceptionDetails) throw new Error("The page couldn't be read. Try again.");
    return result;
  }

  /** The element that holds a frame, in the world of the page around it. */
  async function holder(frame: Frame): Promise<string | null> {
    if (!frame.parent) return null;
    const { backendNodeId } = await send<{ backendNodeId: number }>(
      "DOM.getFrameOwner",
      { frameId: frame.id },
      frame.outer,
    );
    const { object } = await send<{ object: { objectId: string } }>(
      "DOM.resolveNode",
      { backendNodeId, executionContextId: await world(frame.parent) },
      frame.outer,
    );
    return object.objectId;
  }

  async function callOn<T>(objectId: string, session: string | undefined, fn: string): Promise<T> {
    const { result } = await send<Evaluated>(
      "Runtime.callFunctionOn",
      { objectId, functionDeclaration: fn, returnByValue: true },
      session,
    );
    return result.value as T;
  }

  return { send, on, connect, tellAll, frames, evaluate, holder, callOn };
}

export type Devtools = ReturnType<typeof createDevtools>;
