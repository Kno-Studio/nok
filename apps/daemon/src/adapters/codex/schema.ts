import { Effort } from "@nok/contracts";
import { z } from "zod";

/**
 * Guards on just the fields Nok reads from app-server messages. The full shapes are in
 * ./protocol (generated); everything else in a message is ignored.
 */
const Change = z.looseObject({
  path: z.string(),
  kind: z.looseObject({ type: z.string(), move_path: z.string().nullish() }),
  diff: z.string().optional(),
});
export type Change = z.infer<typeof Change>;

/** Reply to the experimental `thread/backgroundTerminals/list`. */
export const BackgroundTerminals = z.looseObject({
  data: z.array(z.looseObject({ itemId: z.string(), processId: z.string() })),
});

export const Item = z.discriminatedUnion("type", [
  z.looseObject({
    type: z.literal("agentMessage"),
    id: z.string(),
    text: z.string(),
    questions: z
      .array(z.looseObject({ title: z.string(), options: z.array(z.string()).nullish() }))
      .nullish(),
  }),
  z.looseObject({
    type: z.literal("commandExecution"),
    id: z.string(),
    command: z.string(),
    cwd: z.string().nullish(),
    processId: z.string().nullish(),
    status: z.string(),
    aggregatedOutput: z.string().nullish(),
    exitCode: z.number().nullish(),
  }),
  z.looseObject({
    type: z.literal("fileChange"),
    id: z.string(),
    changes: z.array(Change),
    status: z.string(),
  }),
  z.looseObject({
    type: z.literal("mcpToolCall"),
    id: z.string(),
    server: z.string(),
    tool: z.string(),
    arguments: z.unknown(),
    status: z.string(),
    result: z.looseObject({ content: z.array(z.unknown()) }).nullish(),
    error: z.looseObject({ message: z.string() }).nullish(),
  }),
  z.looseObject({ type: z.literal("webSearch"), id: z.string(), query: z.string().nullish() }),
  z.looseObject({
    type: z.literal("subAgentActivity"),
    id: z.string(),
    kind: z.string(),
    agentThreadId: z.string(),
    agentPath: z.string(),
    model: z.string().nullish(),
  }),
]);
export type Item = z.infer<typeof Item>;

export const ItemNotification = z.looseObject({ threadId: z.string(), item: z.unknown() });

export const MessageDelta = z.looseObject({
  threadId: z.string(),
  itemId: z.string(),
  delta: z.string(),
});

export const CommandOutput = z.looseObject({
  threadId: z.string(),
  itemId: z.string(),
  delta: z.string(),
});

export const PlanUpdated = z.looseObject({
  threadId: z.string(),
  turnId: z.string(),
  plan: z.array(z.looseObject({ step: z.string(), status: z.string() })),
});

const Tokens = z.looseObject({ inputTokens: z.number(), outputTokens: z.number() });
export const TokenUsage = z.looseObject({
  threadId: z.string(),
  tokenUsage: z.looseObject({ last: Tokens }),
});

const Window = z.looseObject({
  usedPercent: z.number(),
  windowDurationMins: z.number().nullish(),
  resetsAt: z.number().nullish(),
});
export const RateLimits = z.looseObject({
  rateLimits: z.looseObject({
    primary: Window.nullish(),
    secondary: Window.nullish(),
    rateLimitReachedType: z.string().nullish(),
  }),
});
export type RateLimits = z.infer<typeof RateLimits>["rateLimits"];

const TurnError = z.looseObject({ message: z.string(), codexErrorInfo: z.unknown().optional() });
export const ErrorNote = z.looseObject({
  threadId: z.string(),
  willRetry: z.boolean(),
  error: TurnError,
});

export const TurnCompleted = z.looseObject({
  threadId: z.string(),
  turn: z.looseObject({ id: z.string(), status: z.string(), error: TurnError.nullish() }),
});

export const TurnStarted = z.looseObject({
  threadId: z.string(),
  turn: z.looseObject({ id: z.string() }),
});

export const ThreadStarted = z.looseObject({ thread: z.looseObject({ id: z.string() }) });

export const CommandApproval = z.looseObject({
  threadId: z.string(),
  itemId: z.string(),
  command: z.string().nullish(),
  cwd: z.string().nullish(),
  reason: z.string().nullish(),
});

export const FileApproval = z.looseObject({
  threadId: z.string(),
  itemId: z.string(),
  reason: z.string().nullish(),
});

export const UserInputAsk = z.looseObject({
  itemId: z.string(),
  questions: z.array(
    z.looseObject({
      id: z.string(),
      header: z.string().default(""),
      question: z.string(),
      isSecret: z.boolean().default(false),
      options: z
        .array(z.looseObject({ label: z.string(), description: z.string().default("") }))
        .nullish(),
    }),
  ),
});

/** Only the account type and plan are read; the reply also carries an email and ids. */
export const AccountReply = z.looseObject({
  account: z.looseObject({ type: z.string(), planType: z.string().nullish() }).nullable(),
});

export const ModelPage = z.looseObject({
  data: z.array(
    z.looseObject({
      model: z.string(),
      displayName: z.string(),
      description: z.string().nullish(),
      hidden: z.boolean().optional(),
      isDefault: z.boolean().optional(),
      supportedReasoningEfforts: z
        .array(z.looseObject({ reasoningEffort: Effort }))
        .optional()
        .catch(undefined),
      defaultReasoningEffort: Effort.optional().catch(undefined),
    }),
  ),
  nextCursor: z.string().nullish(),
});

export const ThreadPage = z.looseObject({
  data: z.array(
    z.looseObject({
      id: z.string(),
      name: z.string().nullish(),
      preview: z.string(),
      cwd: z.string(),
      updatedAt: z.number(),
      originator: z.string().nullish(),
    }),
  ),
  nextCursor: z.string().nullish(),
});
export type ThreadPage = z.infer<typeof ThreadPage>;
