import { z } from "zod";
import { BrowserLook } from "../browser-look.ts";
import { Ok, SpaceId, ThreadId } from "../common.ts";

const Ref = z.number().int().positive();

const TabId = z.string().min(1).max(40);

/** What an agent asks of its thread's browser. The desktop app carries it out. */
export const BrowserAction = z.discriminatedUnion("kind", [
  /** Where the tab is now, and nothing from the page. */
  z.object({ kind: z.literal("state") }),
  z.object({ kind: z.literal("open"), url: z.url(), newTab: z.boolean().optional() }),
  z.object({ kind: z.literal("tabs") }),
  z.object({ kind: z.literal("switch_tab"), tab: TabId }),
  z.object({ kind: z.literal("close_tab"), tab: TabId }),
  z.object({ kind: z.literal("read") }),
  z.object({ kind: z.literal("console"), onlyErrors: z.boolean() }),
  z.object({
    kind: z.literal("requests"),
    search: z.string().max(500).optional(),
    failed: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("request"), request: z.number().int().positive() }),
  z.object({ kind: z.literal("look"), look: BrowserLook.partial() }),
  z.object({
    kind: z.literal("click"),
    ref: Ref,
    button: z.enum(["left", "right"]).optional(),
    double: z.boolean().optional(),
    /** Answers OK when the page asks to confirm; otherwise it's told Cancel. */
    accept: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("hover"), ref: Ref }),
  z.object({
    kind: z.literal("type"),
    ref: Ref,
    text: z.string().max(10_000),
    submit: z.boolean(),
  }),
  z.object({ kind: z.literal("press"), key: z.string().min(1).max(40), ref: Ref.optional() }),
  z.object({
    kind: z.literal("scroll"),
    to: z.enum(["up", "down", "top", "bottom"]),
    ref: Ref.optional(),
  }),
  z.object({ kind: z.literal("drag"), ref: Ref, to: Ref }),
  z.object({
    kind: z.literal("wait"),
    text: z.string().min(1).max(500),
    gone: z.boolean(),
    seconds: z.number().min(1).max(30),
  }),
  /** Without `ref`, for the file the page just asked for. */
  z.object({
    kind: z.literal("upload"),
    ref: Ref.optional(),
    paths: z.array(z.string()).min(1).max(10),
  }),
  z.object({ kind: z.literal("screenshot"), ref: Ref.optional() }),
]);
export type BrowserAction = z.infer<typeof BrowserAction>;

export const BrowserCommand = z.object({
  action: BrowserAction,
  /** The only site the action may run on, checked right before it does. */
  origin: z.string().nullable(),
  /** Sites whose embedded frames may be read and used too. */
  frames: z.union([z.literal("all"), z.array(z.string())]),
});
export type BrowserCommand = z.infer<typeof BrowserCommand>;

/** A tab of the thread's, as its agent knows it. */
export const BrowserTab = z.object({
  id: TabId,
  url: z.string().nullable(),
  title: z.string(),
  /** The one the agent is using. */
  current: z.boolean(),
});
export type BrowserTab = z.infer<typeof BrowserTab>;

export const BrowserResult = z.object({
  url: z.string(),
  title: z.string(),
  text: z.string().optional(),
  tabs: z.array(BrowserTab).optional(),
  /** What happened on the way, such as a question the page asked. */
  notes: z.array(z.string()).optional(),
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
