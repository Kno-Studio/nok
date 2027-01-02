import type { DesktopBridge } from "@nok/client-runtime";
import { type AgentStatus, type AgentStatuses, agentApp } from "@nok/contracts";

export interface DebugInput {
  app: DesktopBridge["app"] | null;
  browser: string;
  daemon: { version: string; protocol: number } | null;
  connection: string;
  agents: AgentStatuses | null;
}

const yesNo = (v: boolean) => (v ? "yes" : "no");

/** A custom command can print anything, paths included, so only the number is kept. */
const versionIn = (printed: string) => printed.match(/\b\d+\.\d[\w.+-]*/)?.[0] ?? "unknown";

/** Versions and agent status for a bug report. No paths, prompts, repos or account names. */
function agentLines(name: string, agent: AgentStatus): string[] {
  return [
    `${name}: ${agent.version === null ? "not installed" : versionIn(agent.version)}, installed ${yesNo(agent.installed)}, signed in ${yesNo(agent.signedIn)}`,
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
    lines.push(...Object.entries(agents).flatMap(([id, a]) => agentLines(agentApp(id), a)));
  } else {
    lines.push("Agents: unknown");
  }
  return lines.join("\n");
}
