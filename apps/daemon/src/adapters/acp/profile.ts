import type { AgentModel, PermissionMode, PlanStep } from "@nok/contracts";
import type { ToolCall } from "./schema.ts";

export interface MappedTool {
  name: string;
  input: Record<string, unknown>;
}

/** What differs between agents that speak ACP. Everything else is the shared adapter. */
export interface AcpProfile {
  id: string;
  name: string;
  command: string;
  /** Starts the ACP server on stdio. */
  args: string[];
  /** Commands the user runs in a terminal. */
  install: string;
  signIn: string;
  /** The agent's own mode for each of Nok's. */
  modes: Record<PermissionMode, string>;
  /** It has no mode that accepts edits, so in Auto-edit and Auto Nok accepts those in the repos. */
  nokAcceptsEdits?: boolean;
  /** Exits 0 when signed in, unless `signedIn` reads the answer. */
  statusArgs: string[];
  signedIn?: (output: string) => boolean;
  modelsArgs: string[];
  parseModels: (output: string) => AgentModel[];
  /** `_meta` for a new session, for agents that take extra instructions there. */
  sessionMeta?: (instructions: string) => Record<string, unknown>;
  /** Tools this agent describes in its own way. Undefined leaves the call to the shared mapping. */
  mapTool?: (call: ToolCall) => MappedTool | undefined;
  /** This call is only announced so far; an update with the details follows at once. */
  isStub?: (call: ToolCall) => boolean;
  /** Asks the user to choose through the permission request; its options are the choices. */
  isQuestion?: (call: ToolCall) => boolean;
  /** The steps, when this call is the agent's plan rather than a tool. */
  planSteps?: (call: ToolCall) => PlanStep[] | undefined;
  /** Drops what the agent wraps around a command's output. */
  cleanOutput?: (output: string) => string;
  /** What a turn used, for agents that report it outside the protocol's own field. */
  usage?: (replyMeta: unknown) => { inputTokens: number; outputTokens: number } | undefined;
}
