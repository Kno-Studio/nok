import type { TerminalInfo } from "@nok/contracts";
import { z } from "zod";
import { text } from "../mcp/types.ts";
import type { Terminals } from "../pty/terminals.ts";
import {
  answer,
  askOnce,
  askUser,
  notInPlanMode,
  type RegisterTools,
  type ToolScope,
} from "./scope.ts";

const KEYS = {
  enter: "\r",
  "ctrl-c": "\x03",
  "ctrl-d": "\x04",
  escape: "\x1b",
  tab: "\t",
  up: "\x1b[A",
  down: "\x1b[B",
} as const;
const KEY_NAMES = Object.keys(KEYS) as [keyof typeof KEYS, ...(keyof typeof KEYS)[]];

/** Escape codes in text could do what the approval doesn't show. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it finds.
const CONTROL = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/;

const SIZE = { cols: 120, rows: 30 };
const QUIET_MS = 700;

const terminalId = z.string().min(1).optional();
const shortId = (t: TerminalInfo) => t.terminalId.slice(0, 8);
const nameOf = (t: TerminalInfo) => (t.job ? `background job: ${t.title}` : `shell in ${t.cwd}`);
const stateOf = (t: TerminalInfo) =>
  t.exited ? `exited${t.exitCode === null ? "" : ` with ${t.exitCode}`}` : "running";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export function terminalTools(terminals: Terminals, scope: ToolScope): RegisterTools {
  const mine = () => terminals.list().filter((t) => t.threadId === scope.threadId);

  /** The one asked for, by the start of its id, or the newest that fits. */
  const pick = (id: string | undefined, fits: (t: TerminalInfo) => boolean) => {
    if (id === undefined) return mine().findLast(fits);
    const found = mine().find((t) => t.terminalId.startsWith(id));
    if (!found) throw new Error(`No terminal ${id} in this thread. nok_terminals lists them.`);
    return found;
  };

  const show = async (t: TerminalInfo, lines: number) => {
    const shown = await terminals.screen(t.terminalId, lines);
    return text(`[${shortId(t)}] ${nameOf(t)}, ${stateOf(t)}\n\n${shown || "(nothing yet)"}`);
  };

  /** Until it has been quiet for a moment, or the time is up. */
  const settle = async (id: string, seconds: number) => {
    const until = Date.now() + seconds * 1000;
    await wait(Math.min(QUIET_MS, seconds * 1000));
    while (Date.now() < until && terminals.quietFor(id) < QUIET_MS) await wait(100);
  };

  return (server) => {
    server.registerTool(
      "nok_terminals",
      {
        title: "List terminals",
        description:
          "List the terminal tabs of this thread: the user's shells, and commands left running in the background, such as dev servers.",
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      answer(async () => {
        const all = mine().map((t) => `${shortId(t)}  ${nameOf(t)}, ${stateOf(t)}`);
        return text(all.join("\n") || "No terminals are open in this thread.");
      }),
    );

    server.registerTool(
      "nok_terminal_read",
      {
        title: "Read a terminal",
        description:
          "Read the last lines of one of this thread's terminal tabs. Without `terminal`, the newest one. The user is asked the first time you read a shell of theirs.",
        inputSchema: { terminal: terminalId, lines: z.number().int().min(1).max(400).default(80) },
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      answer(async ({ terminal, lines }: { terminal?: string; lines: number }) => {
        const t = pick(terminal, () => true);
        if (!t) return text("No terminals are open in this thread.");
        if (!t.job) await askOnce(scope, "terminal", "nok_terminal_read", { terminal: t.cwd });
        return show(t, lines);
      }),
    );

    server.registerTool(
      "nok_terminal_run",
      {
        title: "Run in a terminal",
        description:
          "Run a command in a terminal tab beside the chat, where the user can watch and stop it. Use it for dev servers, watchers and anything else that keeps running, and when the user wants a command in their terminal. Never start those in your own shell. Uses a free shell of this thread, or opens a new one. Returns the output once the command ends or its server is up; one still going then keeps running, and nok_terminal_read shows more. The user approves the command.",
        inputSchema: {
          command: z.string().trim().min(1).max(4000),
          wait_seconds: z.number().min(1).max(50).default(30),
        },
        annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
      },
      answer(async ({ command, wait_seconds }: { command: string; wait_seconds: number }) => {
        notInPlanMode(scope);
        if (CONTROL.test(command)) throw new Error("A command can't hold control characters.");
        const { threadId, spaceId, cwd } = scope;
        await askUser(scope, "nok_terminal_run", { command, cwd });
        scope.granted.add("terminal");
        const { terminal, report } = terminals.exec({ threadId, spaceId, cwd, ...SIZE, command });
        const id = shortId(terminal);
        const ran = await Promise.race([report, wait(wait_seconds * 1000).then(() => "slow")]);
        if (ran === null) return text("The user closed the terminal.");
        if (typeof ran === "string") return show(terminal, 80);
        const state = { finished: "finished", running: "still running", ended: "shell ended" };
        return text(`[${id}] ${state[ran.state]}\n\n${ran.output || "(no output)"}`);
      }),
    );

    server.registerTool(
      "nok_terminal_write",
      {
        title: "Type in a terminal",
        description:
          "Type in a shell tab the user sees, then return what it shows. Use it to answer a program waiting there, or to stop one with ctrl-c. To run a command, use nok_terminal_run. Opens a shell when none is open. The user approves what you type.",
        inputSchema: {
          terminal: terminalId,
          text: z.string().max(10_000).default(""),
          key: z.enum(KEY_NAMES).optional().describe("Pressed after the text; enter by default"),
          wait_seconds: z.number().min(1).max(120).default(10),
        },
        annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
      },
      answer(
        async (args: {
          terminal?: string;
          text: string;
          key?: keyof typeof KEYS;
          wait_seconds: number;
        }) => {
          notInPlanMode(scope);
          if (CONTROL.test(args.text)) {
            throw new Error("Text can't hold control characters. Use `key` for those.");
          }
          const key = args.key ?? "enter";
          const open = pick(args.terminal, (t) => !t.job && !t.exited);
          if (open?.job) throw new Error("That's a background job, which takes no input.");
          if (open?.exited) throw new Error("That shell has ended. Leave out `terminal`.");
          await askUser(scope, "nok_terminal_write", {
            text: args.text,
            ...(key !== "enter" && { key }),
            cwd: open?.cwd ?? scope.cwd,
          });
          // Answering a program needs what it says next, so this covers reading too.
          scope.granted.add("terminal");
          const { threadId, spaceId, cwd } = scope;
          const t = open ?? terminals.open({ threadId, spaceId, cwd, ...SIZE, announce: true });
          if (!open) await settle(t.terminalId, 3);
          terminals.input(t.terminalId, args.text.replace(/\r?\n/g, "\r") + KEYS[key]);
          await settle(t.terminalId, args.wait_seconds);
          return show(mine().find((x) => x.terminalId === t.terminalId) ?? t, 80);
        },
      ),
    );
  };
}
