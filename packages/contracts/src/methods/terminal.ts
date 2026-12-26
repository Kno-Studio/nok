import { z } from "zod";
import { AgentId } from "../agent.ts";
import { Ok, SpaceId, ThreadId } from "../common.ts";

export const TerminalId = z.string().min(1);

// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it finds.
const CONTROL = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/;

const Size = { cols: z.number().int().min(2).max(1000), rows: z.number().int().min(1).max(1000) };

export const TerminalInfo = z.object({
  terminalId: TerminalId,
  spaceId: SpaceId,
  threadId: ThreadId.nullable(),
  title: z.string(),
  cwd: z.string(),
  exitCode: z.number().int().nullable(),
  exited: z.boolean(),
  /** Set for a command an agent left running in the background: output only, no input. */
  job: z.object({ agent: AgentId, canStop: z.boolean() }).nullable(),
});
export type TerminalInfo = z.infer<typeof TerminalInfo>;

export const terminalMethods = {
  /** A login shell in the thread's first repo (its worktree, if any), else the space's. */
  "terminal.open": {
    params: z.object({ spaceId: SpaceId, threadId: ThreadId.nullable(), ...Size }),
    result: TerminalInfo,
  },
  /**
   * Runs one command in a terminal of its own, in the home folder, for what Nok suggests: an
   * install, a sign-in. It isn't in `terminal.list`, and `terminal_exit` says when it's done.
   */
  "terminal.run": {
    params: z.object({ command: z.string().min(1).max(2000), ...Size }),
    result: z.object({ terminalId: TerminalId }),
  },
  /**
   * Runs a command from a thread in one of its shells, or in a new one if all are busy. Its
   * agent is then told what ran and what it printed.
   */
  "terminal.exec": {
    params: z.object({
      threadId: ThreadId,
      // An escape code could do what the command doesn't show.
      command: z
        .string()
        .trim()
        .min(1)
        .max(4000)
        .refine((text) => !CONTROL.test(text), "A command can't hold control characters."),
      ...Size,
    }),
    result: TerminalInfo,
  },
  "terminal.list": {
    params: z.object({}),
    result: z.object({ terminals: z.array(TerminalInfo) }),
  },
  /** Recent output, so a reopened tab picks up where it was. */
  "terminal.attach": {
    params: z.object({ terminalId: TerminalId }),
    result: z.object({ buffer: z.string() }),
  },
  "terminal.input": {
    params: z.object({ terminalId: TerminalId, data: z.string().max(65_536) }),
    result: Ok,
  },
  "terminal.resize": {
    params: z.object({ terminalId: TerminalId, ...Size }),
    result: Ok,
  },
  /** Stops an agent's background job, when `job.canStop`. */
  "terminal.stop": {
    params: z.object({ terminalId: TerminalId }),
    result: Ok,
  },
  "terminal.close": {
    params: z.object({ terminalId: TerminalId }),
    result: Ok,
  },
} as const;

/** Live terminal traffic. Not part of the thread log, so it carries no seq. */
export const TerminalPush = z.discriminatedUnion("kind", [
  /** An agent started a job or opened a shell; the user's own come with the reply to `terminal.open`. */
  z.object({ kind: z.literal("terminal_opened"), terminalId: TerminalId, terminal: TerminalInfo }),
  z.object({ kind: z.literal("terminal_output"), terminalId: TerminalId, data: z.string() }),
  z.object({
    kind: z.literal("terminal_exit"),
    terminalId: TerminalId,
    exitCode: z.number().int().nullable(),
  }),
]);
export type TerminalPush = z.infer<typeof TerminalPush>;
