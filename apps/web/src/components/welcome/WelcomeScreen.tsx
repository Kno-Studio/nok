import type { AgentSession } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { PageDots } from "@nok/ui/components/page-dots";
import { type ReactNode, useEffect, useState } from "react";
import { NokMark } from "@/components/NokMark";
import { PresetPicker } from "@/components/settings/PresetPicker";
import { ThemeSettings } from "@/components/settings/ThemeSettings";
import { COLUMN } from "@/components/thread/Transcript";
import { agentsStage } from "@/lib/agents";
import { getSession, useNok } from "@/state/session";
import { finishWelcome } from "@/state/ui";
import { WelcomeAgents } from "./WelcomeAgents";
import { WelcomeMode } from "./WelcomeMode";
import { WelcomeSessions } from "./WelcomeSessions";

interface Page {
  id: string;
  label: string;
  title: string;
  hint: string;
  body: ReactNode;
}

const AGENT_HINTS = {
  none: "It runs on coding agents, and there are none on this computer yet. Install one to start.",
  "signed-out": "It runs on your coding agents. Sign in to one to start.",
  ready: "It runs on the coding agents you already use.",
};

/** First run, and later from Settings: a few short pages, each of which can be skipped. */
export function WelcomeScreen() {
  const connected = useNok((s) => s.status === "connected");
  const stage = useNok((s) => agentsStage(s.agents));
  const [sessions, setSessions] = useState<AgentSession[] | null>(null);
  const [at, setAt] = useState(0);

  // Asked for on the first page, so the last one is ready when it's reached.
  useEffect(() => {
    if (!connected) return;
    getSession()
      .request("history.sessions", {})
      .then(
        (r) => setSessions(r.sessions),
        () => setSessions([]),
      );
  }, [connected]);

  const pages: [Page, ...Page[]] = [
    {
      id: "agents",
      label: "Agents",
      title: "Welcome to Nok",
      hint: AGENT_HINTS[stage ?? "ready"],
      body: <WelcomeAgents />,
    },
    {
      id: "theme",
      label: "Theme",
      title: "Pick a theme",
      hint: "Change it any time in Settings > Appearance.",
      body: <ThemeSettings />,
    },
    {
      id: "layout",
      label: "Layout",
      title: "Pick a layout",
      hint: "Where the chat and your tools sit. You can drag any pane later.",
      body: <PresetPicker />,
    },
    {
      id: "mode",
      label: "Permissions",
      title: "How much may agents do?",
      hint: "New threads start this way. Change it in any thread, or in Settings > Permissions.",
      body: <WelcomeMode />,
    },
    {
      id: "sessions",
      label: "Recent sessions",
      title: "Pick up where you left off",
      hint: "Carry on a recent session, or start fresh.",
      body: <WelcomeSessions sessions={sessions} />,
    },
  ];
  const page = pages[at] ?? pages[0];
  const last = at === pages.length - 1;

  return (
    <div className="h-full overflow-y-auto px-8">
      <div
        className={`${COLUMN} mx-auto flex min-h-full flex-col justify-center gap-8 pt-1 pb-header`}
      >
        <div
          key={page.id}
          className="flex animate-in flex-col gap-8 duration-200 fade-in slide-in-from-right-2"
        >
          <div className="flex flex-col gap-2">
            <NokMark size={28} />
            <h1 className="pt-2 text-xl font-semibold text-fg">{page.title}</h1>
            <p className="text-base text-fg-2">{page.hint}</p>
          </div>
          {/* As tall as the longest page, so nothing around it moves from one to the next. */}
          <div className="min-h-88">{page.body}</div>
        </div>
        <div className="flex items-center justify-between gap-4">
          <PageDots
            label="Welcome pages"
            pages={pages}
            current={page.id}
            onSelect={(id) => setAt(pages.findIndex((p) => p.id === id))}
          />
          <div className="flex items-center gap-2">
            {at > 0 ? (
              <Button variant="ghost" onClick={() => setAt(at - 1)}>
                Back
              </Button>
            ) : (
              <Button variant="ghost" onClick={finishWelcome}>
                Skip
              </Button>
            )}
            <Button onClick={last ? finishWelcome : () => setAt(at + 1)}>
              {last ? "Start fresh" : "Continue"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
