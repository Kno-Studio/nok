import { AGENT_IDS, type RpcResult } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { ToolRow } from "@nok/ui/components/tool-row";
import { FileText, History } from "lucide-react";
import { useEffect, useState } from "react";
import { COLUMN } from "@/components/thread/Transcript";
import { AGENT_APPS, isReady } from "@/lib/agents";
import { getSession, useNok } from "@/state/session";
import { finishSetup, ui } from "@/state/ui";
import { AgentLine } from "./AgentLine";
import { CheckAgents } from "./CheckAgents";
import { SetupSection } from "./SetupSection";
import { SkillImport } from "./SkillImport";

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** First run, and later from Settings: what Nok found, laid out like the start screen. */
export function SetupScreen() {
  const agents = useNok((s) => s.agents);
  const spaces = useNok((s) => s.spaces);
  const connected = useNok((s) => s.status === "connected");
  const [history, setHistory] = useState<RpcResult<"history.summary">["agents"] | null>(null);
  const [found, setFound] = useState<RpcResult<"setup.scan">>({ memory: [], skills: [] });
  const hasSpaces = (spaces?.length ?? 0) > 0;
  const ready = AGENT_IDS.some((id) => isReady(agents?.[id]));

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
      <div className={`${COLUMN} mx-auto flex flex-col gap-8 pt-[12vh] pb-12`}>
        <div className="flex flex-col gap-2">
          <h1 className="text-xl font-semibold text-fg">Set up Nok</h1>
          <p className="text-base text-fg-2">Runs on your own Claude Code and Codex.</p>
        </div>

        <SetupSection title="Agents" action={<CheckAgents />}>
          <ul className="flex flex-col">
            {AGENT_IDS.map((id) => (
              <AgentLine key={id} name={AGENT_APPS[id]} status={agents?.[id] ?? null} />
            ))}
          </ul>
        </SetupSection>

        <SetupSection title="Recent sessions">
          <ul className="flex flex-col">
            {AGENT_IDS.map((id) => {
              const h = history?.find((a) => a.agent === id);
              return (
                <li key={id} className="flex h-row items-center gap-2 px-2 text-sm">
                  <History aria-hidden="true" className="size-4 text-fg-3" strokeWidth={1.75} />
                  <span className="flex-1 text-fg-2">{AGENT_APPS[id]}</span>
                  <span className="text-xs text-fg-3">
                    {history === null
                      ? "Looking…"
                      : h?.sessions
                        ? count(h.sessions, "session")
                        : "None"}
                  </span>
                </li>
              );
            })}
          </ul>
        </SetupSection>

        {found.memory.length > 0 && (
          <SetupSection title="Repo instructions">
            <div className="max-h-60 overflow-y-auto px-2">
              {found.memory.map((m) => (
                <ToolRow
                  key={m.path}
                  icon={FileText}
                  meta="Preview"
                  details={
                    <pre className="max-h-60 overflow-auto rounded-row bg-inset px-3 py-2 font-mono text-xs whitespace-pre-wrap text-fg-2">
                      {m.preview}
                    </pre>
                  }
                >
                  <span className="text-fg-3">{m.repo}/</span>
                  {m.file}
                </ToolRow>
              ))}
            </div>
          </SetupSection>
        )}

        {found.skills.length > 0 && (
          <SetupSection title="Skills to copy into Nok">
            <SkillImport
              skills={found.skills}
              onImported={(skills) => setFound({ ...found, skills })}
            />
          </SetupSection>
        )}

        <div className="flex items-center gap-2">
          <Button
            disabled={!ready}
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
  );
}
