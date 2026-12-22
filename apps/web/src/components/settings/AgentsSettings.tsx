import { AGENT_IDS, type AgentStatus } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { Check, CircleAlert } from "lucide-react";
import { CheckAgents } from "@/components/setup/CheckAgents";
import { CopyCommand } from "@/components/setup/CopyCommand";
import { AGENT_APPS, isReady } from "@/lib/agents";
import { useNok } from "@/state/session";
import { openSettings } from "@/state/ui";

export function AgentsSettings() {
  const agents = useNok((s) => s.agents);
  return (
    <SettingGroup
      title="On this computer"
      hint="Nok runs them with your own subscriptions and never sees your sign-in."
      action={<CheckAgents />}
    >
      {AGENT_IDS.map((id) => (
        <AgentSetting key={id} name={AGENT_APPS[id]} status={agents?.[id] ?? null} />
      ))}
    </SettingGroup>
  );
}

function AgentSetting({ name, status }: { name: string; status: AgentStatus | null }) {
  const ready = isReady(status);
  return (
    <SettingRow
      icon={
        ready ? (
          <Check className="text-add-fg" strokeWidth={2} />
        ) : (
          <CircleAlert className="text-tint-edit" strokeWidth={2} />
        )
      }
      label={
        <>
          {name}
          {status?.version && (
            <span className="ml-2 font-mono text-xs text-fg-3">{status.version}</span>
          )}
        </>
      }
      hint={
        status === null
          ? "Checking…"
          : ready
            ? `Signed in${status.plan ? ` · ${status.plan}` : ""}`
            : status.message
      }
      control={
        ready && (
          <Button variant="soft" onClick={() => openSettings("usage")}>
            Usage
          </Button>
        )
      }
    >
      {status?.fix && <CopyCommand command={status.fix} />}
      {!status?.fix && status?.update && (
        <span className="flex min-w-0 items-center gap-2 text-sm text-fg-3">
          {status.update.version} is out
          <CopyCommand command={status.update.command} />
        </span>
      )}
    </SettingRow>
  );
}
