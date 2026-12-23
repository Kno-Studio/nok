import { z } from "zod";
import { Ok, SpaceId, ThreadId } from "../common.ts";

const Ref = z.number().int().positive();

/** What an agent asks of its thread's browser tab. The desktop app carries it out. */
export const BrowserAction = z.discriminatedUnion("kind", [
  /** Where the tab is now, and nothing from the page. */
  z.object({ kind: z.literal("state") }),
  z.object({ kind: z.literal("open"), url: z.url() }),
  z.object({ kind: z.literal("read") }),
  z.object({ kind: z.literal("click"), ref: Ref }),
  z.object({
    kind: z.literal("type"),
    ref: Ref,
    text: z.string().max(10_000),
    submit: z.boolean(),
  }),
  z.object({ kind: z.literal("screenshot"), ref: Ref.optional() }),
]);
export type BrowserAction = z.infer<typeof BrowserAction>;

export const BrowserCommand = z.object({
  action: BrowserAction,
  /** The only site the action may run on, checked right before it does. */
  origin: z.string().nullable(),
});
export type BrowserCommand = z.infer<typeof BrowserCommand>;

export const BrowserResult = z.object({
  url: z.string(),
  title: z.string(),
  text: z.string().optional(),
  image: z.object({ mime: z.string(), data: z.string() }).optional(),
});
export type BrowserResult = z.infer<typeof BrowserResult>;

const RequestId = z.string().min(1);

export const browserMethods = {
  /** Sent at once by the client that takes a command, so the daemon knows there is one. */
  "browser.accept": { params: z.object({ requestId: RequestId }), result: Ok },
  "browser.finish": {
    params: z.object({
      requestId: RequestId,
      outcome: z.union([
        z.object({ result: BrowserResult }),
        z.object({ error: z.string().max(2000) }),
      ]),
    }),
    result: Ok,
  },
} as const;

/** Not part of the thread log, so it carries no seq. */
export const BrowserPush = z.object({
  kind: z.literal("browser_command"),
  requestId: RequestId,
  spaceId: SpaceId,
  threadId: ThreadId,
  command: BrowserCommand,
});
export type BrowserPush = z.infer<typeof BrowserPush>;
