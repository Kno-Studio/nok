import { Button } from "@nok/ui/components/button";
import { useEffect, useState } from "react";
import { NokMark } from "@/components/NokMark";
import { getSession, useNok } from "@/state/session";
import { finishSetup, ui } from "@/state/ui";
import { AgentRow } from "./AgentRow";

export function SetupScreen() {
  const agents = useNok((s) => s.agents);
  const spaces = useNok((s) => s.spaces);
  const connected = useNok((s) => s.status === "connected");
  const [history, setHistory] = useState<{ sessions: number; projects: number } | null>(null);
  const hasSpaces = (spaces?.length ?? 0) > 0;

  useEffect(() => {
    if (!connected) return;
    getSession()
      .request("history.summary", {})
      .then(setHistory, () => setHistory({ sessions: 0, projects: 0 }));
  }, [connected]);

  return (
    <div className="flex h-full items-center justify-center overflow-y-auto px-8">
      <div className="flex w-full max-w-lg flex-col gap-8">
        <div className="flex flex-col gap-2">
          <NokMark size={24} />
          <h1 className="pt-2 text-xl font-semibold">Set up Nok</h1>
          <p className="text-base text-fg-2">
            Nok drives the agent CLIs you already use, on your own subscription. Nothing leaves this
            machine.
          </p>
        </div>

        <section aria-labelledby="setup-agents" className="flex flex-col gap-2">
          <h2 id="setup-agents" className="text-xs text-fg-3">
            Agents
          </h2>
          <AgentRow name="Claude Code" agent={agents?.claude ?? null} />
          <AgentRow name="Codex" agent={agents?.codex ?? null} />
        </section>

        <section aria-labelledby="setup-history" className="flex flex-col gap-2">
          <h2 id="setup-history" className="text-xs text-fg-3">
            History
          </h2>
          <p className="text-sm text-fg-2">
            {history === null
              ? "Looking for Claude Code sessions…"
              : history.sessions === 0
                ? "No Claude Code sessions yet."
                : `Claude Code sessions: ${history.sessions} in ${history.projects} ${history.projects === 1 ? "project" : "projects"}. Pick them up from the start screen.`}
          </p>
        </section>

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
  );
}
