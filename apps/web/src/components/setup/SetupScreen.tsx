import type { RpcResult } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { ToolRow } from "@nok/ui/components/tool-row";
import { FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { NokMark } from "@/components/NokMark";
import { AGENT_APPS } from "@/lib/agents";
import { getSession, useNok } from "@/state/session";
import { finishSetup, ui } from "@/state/ui";
import { AgentRow } from "./AgentRow";
import { CheckAgents } from "./CheckAgents";
import { SetupSection } from "./SetupSection";
import { SkillImport } from "./SkillImport";

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function SetupScreen() {
  const agents = useNok((s) => s.agents);
  const spaces = useNok((s) => s.spaces);
  const connected = useNok((s) => s.status === "connected");
  const [history, setHistory] = useState<RpcResult<"history.summary">["agents"] | null>(null);
  const [found, setFound] = useState<RpcResult<"setup.scan">>({ memory: [], skills: [] });
  const hasSpaces = (spaces?.length ?? 0) > 0;
  const used = history?.filter((h) => h.sessions > 0);

  useEffect(() => {
    if (!connected) return;
    const session = getSession();
    session.request("history.summary", {}).then(
      (r) => setHistory(r.agents),
      () => setHistory([]),
    );
    session.request("setup.scan", {}).then(setFound, () => {});
  }, [connected]);

  return (
    <div className="h-full overflow-y-auto px-8">
      <div className="flex min-h-full items-center justify-center py-8">
        <div className="flex w-full max-w-lg min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <NokMark size={24} />
            <h1 className="pt-2 text-xl font-semibold">Set up Nok</h1>
            <p className="text-base text-fg-2">
              Nok drives the agent CLIs you already use, on your own subscription. Your prompts go
              to those agents; Nok keeps its own data on this machine.
            </p>
          </div>

          <SetupSection title="Agents" action={<CheckAgents />}>
            <AgentRow name="Claude Code" agent={agents?.claude ?? null} />
            <AgentRow name="Codex" agent={agents?.codex ?? null} />
          </SetupSection>

          <SetupSection title="Recent sessions">
            <p className="text-sm text-fg-2">
              {used === undefined
                ? "Looking for sessions…"
                : used.length === 0
                  ? "No sessions yet."
                  : `${used.map((h) => `${AGENT_APPS[h.agent]}: ${count(h.sessions, "session")} in ${count(h.projects, "project")}`).join(". ")}. Pick them up from the start screen.`}
            </p>
          </SetupSection>

          {found.memory.length > 0 && (
            <SetupSection
              title="Repo instructions"
              hint="Your agents read these where they are. Nok doesn’t copy or change them."
            >
              <div className="max-h-60 overflow-y-auto">
                {found.memory.map((m) => (
                  <ToolRow
                    key={m.path}
                    icon={FileText}
                    label={`${m.repo}/${m.file}`}
                    meta="Preview"
                    output={m.preview}
                  />
                ))}
              </div>
            </SetupSection>
          )}

          {found.skills.length > 0 && (
            <SetupSection
              title="Skills"
              hint="Tick the ones to copy into ~/.nok/skills, where a later version of Nok will share them between agents. The originals stay."
            >
              <SkillImport
                skills={found.skills}
                onImported={(skills) => setFound({ ...found, skills })}
              />
            </SetupSection>
          )}

          <div className="flex items-center gap-2">
            <Button
              onClick={() => {
                finishSetup();
                if (!hasSpaces) ui.set({ spaceDialog: { open: true } });
              }}
            >
              {hasSpaces ? "Continue" : "Continue: add a space"}
            </Button>
            <Button variant="ghost" onClick={finishSetup}>
              Skip for now
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
