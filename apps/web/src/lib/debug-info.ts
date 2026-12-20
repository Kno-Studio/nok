import type { DesktopBridge } from "@nok/client-runtime";
import type { AgentStatus } from "@nok/contracts";

export interface DebugInput {
  app: DesktopBridge["app"] | null;
  browser: string;
  daemon: { version: string; protocol: number } | null;
  connection: string;
  agent: AgentStatus | null;
}

const yesNo = (v: boolean) => (v ? "yes" : "no");

/** Versions and agent status for a bug report. No paths, prompts, repos or account names. */
export function formatDebugInfo({ app, browser, daemon, connection, agent }: DebugInput): string {
  const lines = [
    "Nok debug info",
    app
      ? `App: desktop ${app.version} (Electron ${app.electron}, ${app.platform})`
      : `App: web (${browser})`,
    daemon ? `Daemon: ${daemon.version}, protocol ${daemon.protocol}` : "Daemon: unknown",
    `Connection: ${connection}`,
  ];
  if (agent) {
    lines.push(
      `Claude Code: ${agent.version ?? "not installed"}, installed ${yesNo(agent.installed)}, signed in ${yesNo(agent.signedIn)}`,
      `Claude plan: ${agent.plan ?? "unknown"}, models ${agent.models.length}`,
    );
  } else {
    lines.push("Claude Code: unknown");
  }
  return lines.join("\n");
}
