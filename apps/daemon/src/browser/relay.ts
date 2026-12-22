import { randomUUID } from "node:crypto";
import type { BrowserCommand, BrowserPush, BrowserResult } from "@nok/contracts";

interface Waiting {
  resolve: (result: BrowserResult) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export type BrowserOutcome = { result: BrowserResult } | { error: string };

export const NO_BROWSER =
  "Nok's browser is only in the desktop app, and it isn't open. Ask the user to open it.";

/** Passes browser commands to the desktop app, which has the browser, and its answers back. */
export function createBrowserRelay({
  broadcast,
  acceptMs = 3_000,
  finishMs = 45_000,
}: {
  broadcast: (msg: BrowserPush) => void;
  acceptMs?: number;
  finishMs?: number;
}) {
  const waiting = new Map<string, Waiting>();

  const expire = (requestId: string, ms: number, message: string) =>
    setTimeout(() => {
      waiting.get(requestId)?.reject(new Error(message));
      waiting.delete(requestId);
    }, ms);

  return {
    run(
      tab: { threadId: string; spaceId: string },
      command: BrowserCommand,
    ): Promise<BrowserResult> {
      const requestId = randomUUID();
      return new Promise((resolve, reject) => {
        const timer = expire(requestId, acceptMs, NO_BROWSER);
        waiting.set(requestId, { resolve, reject, timer });
        const { threadId, spaceId } = tab;
        broadcast({ kind: "browser_command", requestId, threadId, spaceId, command });
      });
    },
    accept(requestId: string) {
      const w = waiting.get(requestId);
      if (!w) return;
      clearTimeout(w.timer);
      w.timer = expire(requestId, finishMs, "The browser didn't answer in time.");
    },
    finish(requestId: string, outcome: BrowserOutcome) {
      const w = waiting.get(requestId);
      if (!w) return;
      clearTimeout(w.timer);
      waiting.delete(requestId);
      if ("error" in outcome) w.reject(new Error(outcome.error));
      else w.resolve(outcome.result);
    },
  };
}

export type BrowserRelay = ReturnType<typeof createBrowserRelay>;
