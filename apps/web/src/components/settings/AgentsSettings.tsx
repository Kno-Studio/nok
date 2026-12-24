import { type AgentId, type AgentSkill, type AgentStatus, agentApp } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { Skeleton } from "@nok/ui/components/skeleton";
import { Check, CircleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { CheckAgents } from "@/components/welcome/CheckAgents";
import { CopyCommand } from "@/components/welcome/CopyCommand";
import { agentIds, fixTitle, isReady } from "@/lib/agents";
import { getSession, useNok } from "@/state/session";
import { openSettings } from "@/state/ui";
import { SkillImport } from "./SkillImport";

export function AgentsSettings() {
  const agents = useNok((s) => s.agents);
  const [skills, setSkills] = useState<AgentSkill[]>([]);
  useEffect(() => {
    getSession()
      .request("setup.scan", {})
      .then(
        (r) => setSkills(r.skills),
        () => {},
      );
  }, []);
  return (
    <>
      <SettingGroup
        title="On this computer"
        hint="Nok runs them with your own subscriptions and never sees your sign-in."
        action={<CheckAgents />}
      >
        {agentIds(agents).map((id) => (
          <AgentSetting key={id} id={id} status={agents?.[id] ?? null} />
        ))}
      </SettingGroup>
      {skills.length > 0 && (
        <SettingGroup title="Skills" hint="Copy your agents’ own skills into Nok.">
          <div className="p-2">
            <SkillImport skills={skills} onImported={setSkills} />
          </div>
        </SettingGroup>
      )}
    </>
  );
}

function AgentSetting({ id, status }: { id: AgentId; status: AgentStatus | null }) {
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
          {agentApp(id)}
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
      {status?.fix && <CopyCommand title={fixTitle(id, status)} command={status.fix} />}
      {!status?.fix && status?.update && (
        <span className="flex min-w-0 items-center gap-2 text-sm text-fg-3">
          {status.update.version} is out
          <CopyCommand title={`Update ${agentApp(id)}`} command={status.update.command} />
        </span>
      )}
    </SettingRow>
  );
}
