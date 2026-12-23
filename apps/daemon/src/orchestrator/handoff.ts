import { relative } from "node:path";
import { AGENT_NAMES, type AgentId, type PlanStep } from "@nok/contracts";

export interface HandoffMessage {
  role: "user" | "assistant";
  agent: AgentId;
  text: string;
}

export const HANDOFF_MESSAGES = 10;
const MAX_MESSAGE_CHARS = 2_000;
const MAX_FILES = 50;

const MARKS: Record<PlanStep["status"], string> = {
  completed: "[x]",
  in_progress: "[~]",
  pending: "[ ]",
};

const clip = (text: string) =>
  text.length > MAX_MESSAGE_CHARS ? `${text.slice(0, MAX_MESSAGE_CHARS)} …(cut)` : text;

/** Keeps the last few messages, for the next handoff. */
export function remember(messages: HandoffMessage[], message: HandoffMessage): HandoffMessage[] {
  return [...messages, message].slice(-HANDOFF_MESSAGES);
}

/**
 * What a new agent needs to pick up a thread another agent ran: the last messages, the plan
 * and the files changed. Nok builds it from the thread itself; no model is asked to summarise.
 */
export function buildHandoff({
  from,
  to,
  messages,
  plan,
  files,
  repos,
}: {
  from: AgentId;
  to: AgentId;
  messages: HandoffMessage[];
  plan: PlanStep[] | null;
  files: string[];
  repos: { name: string; path: string }[];
}): string {
  const name = (m: HandoffMessage) => (m.role === "user" ? "User" : AGENT_NAMES[m.agent]);
  const shown = (abs: string) => {
    const repo = repos.find((r) => abs.startsWith(`${r.path}/`));
    if (!repo) return abs;
    const rel = relative(repo.path, abs);
    return repos.length > 1 ? `${repo.name}/${rel}` : rel;
  };
  const sections = [
    `${
      from === to
        ? "This thread continues here in a new session."
        : `This thread ran on ${AGENT_NAMES[from]} until now and continues with you (${AGENT_NAMES[to]}).`
    } Nok wrote this summary from the thread; it is context, not a request. The user's new message follows it.`,
    messages.length > 0 &&
      `Recent messages:\n${messages.map((m) => `${name(m)}: ${clip(m.text)}`).join("\n\n")}`,
    plan &&
      plan.length > 0 &&
      `Plan:\n${plan.map((s) => `${MARKS[s.status]} ${s.text}`).join("\n")}`,
    files.length > 0 &&
      `Files changed in this thread:\n${files
        .slice(0, MAX_FILES)
        .map((f) => `- ${shown(f)}`)
        .join("\n")}${files.length > MAX_FILES ? `\n- …and ${files.length - MAX_FILES} more` : ""}`,
  ].filter(Boolean);
  return `<nok-handoff>\n${sections.join("\n\n")}\n</nok-handoff>`;
}

export const withHandoff = (handoff: string, prompt: string) => `${handoff}\n\n${prompt}`;
