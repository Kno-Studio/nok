import type {
  AgentEvent,
  AgentId,
  AgentQuestion,
  AgentSession,
  AgentStatus,
  Effort,
  PermissionMode,
  QuestionAnswers,
} from "@nok/contracts";
import type { McpHost } from "../mcp/host.ts";
import type { RepoRef, TurnContext } from "../mcp/types.ts";

export interface ApprovalRequest {
  toolName: string;
  input: unknown;
  toolCallId: string | null;
  /** Set when the agent wants answers rather than permission. */
  questions?: AgentQuestion[];
}

export interface ApprovalDecision {
  allow: boolean;
  answers?: QuestionAnswers;
  /** The user's own words with a no. Part of `message` too, for agents that take one. */
  reason?: string;
  message?: string;
}

/** A command the agent left running in the background. */
export interface BackgroundJob {
  command: string;
  cwd: string;
  /** Only when the agent has a way to stop one job without ending the turn. */
  stop?: () => void;
}

export interface JobHandle {
  output: (data: string) => void;
  /** The exit code, or null when the agent doesn't say. Later calls do nothing. */
  exit: (exitCode: number | null) => void;
}

/** Another agent the running one started, such as a Claude or Codex sub-agent. */
export interface Subagent {
  /** The call that started it. */
  toolCallId: string;
  title: string;
  /** What it was asked to do, or its title when the provider doesn't say. */
  prompt: string;
  model?: string;
  /** Only when it can be stopped without stopping the agent that started it. */
  stop?: () => void;
}

export interface SubagentHandle {
  /** Its events, in the same form as a turn's. `done` ends its turn. */
  push: (event: AgentEvent) => void;
  /** Starts another turn, when it's given more work after `done`. */
  begin: (prompt: string) => void;
  requestApproval: (request: ApprovalRequest) => Promise<ApprovalDecision>;
}

/** A turn the agent started by itself, such as to report on a background job that ended. */
export interface Continuation {
  sessionId: string;
  events: AsyncIterable<AgentEvent>;
  interrupt: () => void;
}

export interface TurnInput {
  prompt: string;
  /** Images sent with the prompt, as files on this computer. */
  images?: { path: string; mime: string }[];
  repos: RepoRef[];
  resumeSessionId?: string;
  /** Leaves that session as it is and goes on from this checkpoint of it in a new one. */
  branchAt?: string;
  model?: string;
  /** One of the model's levels. Missing leaves it to the agent. */
  effort?: Effort;
  systemPrompt?: string;
  /** Defaults to supervised. Read again each turn, so a change applies from the next one. */
  permission?: PermissionMode;
  /** Extra environment for the agent's commands, such as the profile's git identity. */
  env?: Record<string, string>;
  signal?: AbortSignal;
  /**
   * Asks the user to approve an action. Must resolve (never reject); a missing handler means
   * the adapter denies anything that needs approval.
   */
  requestApproval?: (request: ApprovalRequest) => Promise<ApprovalDecision>;
  /** Adds the thread's own tools, such as its terminals, to the agent's Nok MCP server. */
  registerTools?: TurnContext["registerTools"];
  /**
   * Lets the agent go on by itself after the turn; false turns that down. Without it, the turn
   * stays open for as long as the agent has something running.
   */
  onContinue?: (turn: Continuation) => boolean;
  /** Shows a background job to the user. It may outlive the turn. */
  startJob?: (job: BackgroundJob) => JobHandle;
  /** Gives an agent started by this one its own thread. It may outlive the turn. */
  startSubagent?: (subagent: Subagent) => SubagentHandle;
}

export type RunTurn = (input: TurnInput) => AsyncIterable<AgentEvent>;

export interface AgentSetup {
  command?: string;
  mcp: { host: McpHost; url: () => string };
}

/** One coding agent. Everything Nok knows about a provider sits behind this. */
export interface Agent {
  id: AgentId;
  runTurn: RunTurn;
  status: () => Promise<AgentStatus>;
  /** Its own past sessions, when it can list them. */
  sessions?: () => Promise<AgentSession[]>;
  summary?: () => Promise<{ sessions: number; projects: number }>;
  /** Where it keeps the user's skills. */
  skillsDir?: string;
  close?: () => void;
}
