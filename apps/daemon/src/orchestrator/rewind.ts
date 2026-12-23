import type { AgentId, PlanStep } from "@nok/contracts";
import { rpcError } from "../rpc-error.ts";
import type { HandoffMessage } from "./handoff.ts";

/** Where a thread's agent stands: the session it's in and what it knows so far. */
export interface Position {
  agent: AgentId;
  sessionId?: string;
  resumeCwd?: string;
  /** The session's last finished turn, when the agent can branch off from it. */
  checkpoint?: string;
  /** The next turn branches off at `checkpoint` instead of continuing the session. */
  branching?: boolean;
  /** The next turn starts a new session, seeded with a handoff from this agent. */
  handoffFrom?: AgentId;
  messages: HandoffMessage[];
  plan: PlanStep[] | null;
}

/** The position just before one of the user's messages. */
export interface RewindPoint extends Position {
  messageId: string;
}

export interface Rewindable extends Position {
  points: RewindPoint[];
  parked?: Omit<Position, "messages" | "plan">;
}

/** Call before the message counts as part of the thread. */
export function markPoint(thread: Rewindable, messageId: string) {
  const { agent, sessionId, resumeCwd, checkpoint, branching, handoffFrom, messages, plan } =
    thread;
  thread.points.push({
    messageId,
    agent,
    sessionId,
    resumeCwd,
    checkpoint,
    branching,
    handoffFrom,
    messages,
    plan,
  });
}

export function findPoint(thread: Rewindable, messageId: string): RewindPoint {
  const point = thread.points.find((p) => p.messageId === messageId);
  if (!point) throw rpcError("not_found", "That message is no longer in this thread.");
  // It began in the agent's own app, and Nok never saw that part.
  if (point.messages.length === 0 && point.sessionId) {
    throw rpcError("bad_request", "Nok can't go back to before it picked this session up.");
  }
  return point;
}

/** What a thread that goes on from `point` starts with. */
export function resumeFrom(point: RewindPoint, agent: AgentId): Position {
  const { messages, plan, sessionId, checkpoint, resumeCwd } = point;
  if (messages.length === 0) return { agent, messages, plan };
  if (agent === point.agent && sessionId && checkpoint) {
    return { agent, messages, plan, sessionId, checkpoint, resumeCwd, branching: true };
  }
  return { agent, messages, plan, handoffFrom: point.handoffFrom ?? point.agent };
}

/** Puts the thread at `position`, clearing whatever it doesn't mention. */
export function moveTo(thread: Rewindable, position: Position) {
  thread.agent = position.agent;
  thread.sessionId = position.sessionId;
  thread.resumeCwd = position.resumeCwd;
  thread.checkpoint = position.checkpoint;
  thread.branching = position.branching;
  thread.handoffFrom = position.handoffFrom;
  thread.messages = position.messages;
  thread.plan = position.plan;
  thread.parked = undefined;
}

export function rewind(thread: Rewindable, messageId: string) {
  const point = findPoint(thread, messageId);
  thread.points = thread.points.slice(0, thread.points.indexOf(point));
  moveTo(thread, resumeFrom(point, thread.agent));
}

/** Notes where the session stands once a turn is over. */
export function turnDone(thread: Rewindable, checkpoint?: string) {
  if (thread.branching) {
    // The agent couldn't branch off, so the next try starts over from a summary.
    thread.branching = undefined;
    thread.sessionId = undefined;
    thread.resumeCwd = undefined;
    thread.handoffFrom = thread.agent;
  }
  thread.checkpoint = checkpoint;
}
