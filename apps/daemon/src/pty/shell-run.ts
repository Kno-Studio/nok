import { basename } from "node:path";
import type { TerminalReport } from "@nok/contracts";
import { createRing } from "./ring.ts";

const ESC = "\x1b";
/** Shells turn this on while they wait for a command, and off while one runs. */
const WAITING = `${ESC}[?2004h`;
const WORKING = `${ESC}[?2004l`;
/** zsh prints this mark before a new prompt, to show output that ended without a newline. */
const NEW_PROMPT = `${ESC}[1m${ESC}[7m`;

const POLL_MS = 150;
const READY_MS = 10_000;
const SETTLED_MS = 500;
/** A server prints its address and goes quiet. By then there is something to tell the agent. */
const SERVING_MS = 3_000;
const ADDRESS = /https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])/;
/** Anything else may be a slow build, or a question to the user. */
const QUIET_MS = 60_000;
const LONGEST_MS = 10 * 60_000;
const BUFFER = 256 * 1024;

export interface RunnableShell {
  /** The program in front: the shell itself when nothing runs in it. */
  process: () => string;
  write: (data: string) => void;
  /** Everything it printed lately. */
  recent: () => string;
  quietFor: () => number;
  onData: (listener: (data: string) => void) => () => void;
  state: () => "open" | "ended" | "closed";
}

const marks = (text: string) => ({
  known: text.includes(WAITING),
  waiting: text.lastIndexOf(WAITING) > text.lastIndexOf(WORKING),
});

export function isIdle(shell: RunnableShell, name: string): boolean {
  if (shell.state() !== "open") return false;
  const { known, waiting } = marks(shell.recent());
  return shell.process().replace(/^-/, "") === basename(name) && (waiting || !known);
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Types a command in a shell and follows it until it's done, or until it looks like a server.
 * Null when the user closed the terminal.
 */
export async function runInShell(
  shell: RunnableShell,
  name: string,
  command: string,
): Promise<{ data: string; state: TerminalReport["state"] } | null> {
  const readyBy = Date.now() + READY_MS;
  while (!isIdle(shell, name) || !shell.recent() || !settled(shell)) {
    if (shell.state() === "closed") return null;
    if (shell.state() === "ended" || Date.now() > readyBy) break;
    await wait(POLL_MS);
  }

  const { known } = marks(shell.recent());
  const ring = createRing(BUFFER);
  // What the shell prints while the command is typed isn't its output.
  let typed = known ? "" : null;
  const stop = shell.onData((data) => {
    if (typed === null) return ring.push(data);
    typed += data;
    const at = typed.indexOf(WORKING);
    if (at === -1) return;
    ring.push(typed.slice(at + WORKING.length));
    typed = null;
  });

  // Pasted as one piece where the shell can take it, so several lines run as one command.
  const text = command.replace(/\r?\n/g, known ? "\n" : "\r");
  shell.write(known ? `\x15${ESC}[200~${text}${ESC}[201~\r` : `\x15${text}\r`);

  const began = Date.now();
  try {
    while (true) {
      await wait(POLL_MS);
      const elapsed = Date.now() - began;
      const state = shell.state();
      if (state === "closed") return null;
      const data = ring.text();
      if (state === "ended") return { data, state };
      const back = known
        ? typed === null && marks(data).waiting && isIdle(shell, name)
        : elapsed > SETTLED_MS && isIdle(shell, name) && settled(shell);
      if (back) return { data: beforePrompt(data), state: "finished" };
      const quiet = data !== "" && shell.quietFor() > (ADDRESS.test(data) ? SERVING_MS : QUIET_MS);
      if (quiet || elapsed > LONGEST_MS) return { data, state: "running" };
    }
  } finally {
    stop();
  }
}

const settled = (shell: RunnableShell) =>
  marks(shell.recent()).waiting || shell.quietFor() > SETTLED_MS;

function beforePrompt(data: string): string {
  const at = data.lastIndexOf(NEW_PROMPT);
  return at === -1 ? data : data.slice(0, at);
}
