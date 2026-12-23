import { type AgentStatus, agentApp } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { Skeleton } from "@nok/ui/components/skeleton";
import { Check, CircleAlert } from "lucide-react";
import { CheckAgents } from "@/components/setup/CheckAgents";
import { CopyCommand } from "@/components/setup/CopyCommand";
import { agentIds, isReady } from "@/lib/agents";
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
      {agentIds(agents).map((id) => (
        <AgentSetting key={id} name={agentApp(id)} status={agents?.[id] ?? null} />
      ))}
    </SettingGroup>
  );
}

function AgentSetting({ name, status }: { name: string; status: AgentStatus | null }) {
  const ready = isReady(status);
  return (
    <SettingRow
      icon={
        status === null ? (
          <Skeleton className="size-4" />
        ) : ready ? (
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
        status === null ? (
          <Skeleton className="my-1 h-3 w-32" />
        ) : ready ? (
          `Signed in${status.plan ? ` · ${status.plan}` : ""}`
        ) : (
          status.message
        )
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
