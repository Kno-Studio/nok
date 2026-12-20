import type { DesktopBridge } from "@nok/client-runtime";
import type { AgentStatus, AgentStatuses } from "@nok/contracts";

export interface DebugInput {
  app: DesktopBridge["app"] | null;
  browser: string;
  daemon: { version: string; protocol: number } | null;
  connection: string;
  agents: AgentStatuses | null;
}

const yesNo = (v: boolean) => (v ? "yes" : "no");

/** Versions and agent status for a bug report. No paths, prompts, repos or account names. */
function agentLines(name: string, agent: AgentStatus): string[] {
  return [
    `${name}: ${agent.version ?? "not installed"}, installed ${yesNo(agent.installed)}, signed in ${yesNo(agent.signedIn)}`,
    `${name} plan: ${agent.plan ?? "unknown"}, models ${agent.models.length}`,
  ];
}

export function formatDebugInfo({ app, browser, daemon, connection, agents }: DebugInput): string {
  const lines = [
    "Nok debug info",
    app
      ? `App: desktop ${app.version} (Electron ${app.electron}, ${app.platform})`
      : `App: web (${browser})`,
    daemon ? `Daemon: ${daemon.version}, protocol ${daemon.protocol}` : "Daemon: unknown",
    `Connection: ${connection}`,
  ];
  if (agents) {
    lines.push(...agentLines("Claude Code", agents.claude), ...agentLines("Codex", agents.codex));
  } else {
    lines.push("Agents: unknown");
  }
  return lines.join("\n");
}
