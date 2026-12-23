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
  /** Exits 0 when signed in. */
  statusArgs: string[];
  modelsArgs: string[];
  parseModels: (output: string) => AgentModel[];
  /** `_meta` for a new session, for agents that take extra instructions there. */
  sessionMeta?: (instructions: string) => Record<string, unknown>;
  /** Tools this agent describes in its own way. Undefined leaves the call to the shared mapping. */
  mapTool?: (call: ToolCall) => MappedTool | undefined;
  /** The steps, when this call is the agent's plan rather than a tool. */
  planSteps?: (call: ToolCall) => PlanStep[] | undefined;
  /** Drops what the agent wraps around a command's output. */
  cleanOutput?: (output: string) => string;
}
