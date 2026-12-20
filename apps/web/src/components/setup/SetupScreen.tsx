import type { AgentStatus } from "@nok/contracts";
import { Check, CircleAlert } from "lucide-react";
import { useState } from "react";
import { NokMark } from "@/components/NokMark";
import { Button } from "@/components/ui/button";
import { SOUND_KEY, soundOn } from "@/hooks/useAttention";

interface SetupScreenProps {
  agent: AgentStatus | null;
  history: { sessions: number; projects: number } | null;
  hasSpaces: boolean;
  onContinue: () => void;
  onSkip: () => void;
}

export function SetupScreen({ agent, history, hasSpaces, onContinue, onSkip }: SetupScreenProps) {
  const ready = agent?.installed && agent.signedIn;
  const [sound, setSound] = useState(soundOn);
  return (
    <div className="flex h-full items-center justify-center px-8">
      <div className="flex w-full max-w-lg flex-col gap-7">
        <div className="flex flex-col gap-3">
          <NokMark size={24} />
          <h1 className="text-display font-semibold tracking-display">Set up Nok</h1>
          <p className="text-base text-fg-2">
            Nok drives the agent CLIs you already use, on your own subscription. Nothing leaves this
            machine.
          </p>
        </div>

        <section aria-label="Agents" className="flex flex-col gap-2">
          <h2 className="text-meta font-medium text-fg-subtle">Agents</h2>
          <div className="flex items-start gap-2.5 text-sm">
            {ready ? (
              <Check aria-hidden="true" className="mt-0.5 size-3.5 text-ink" strokeWidth={2} />
            ) : (
              <CircleAlert
                aria-hidden="true"
                className="mt-0.5 size-3.5 text-ink"
                strokeWidth={2}
              />
            )}
            <div className="flex flex-col gap-0.5">
              <span className="text-ink">
                Claude Code
                {agent?.version && (
                  <span className="ml-1.5 font-mono text-meta text-fg-subtle">{agent.version}</span>
                )}
              </span>
              <span className="text-note text-fg-muted">
                {agent === null
                  ? "Checking…"
                  : ready
                    ? `Signed in${agent.plan ? ` · ${agent.plan}` : ""}`
                    : agent.message}
              </span>
            </div>
          </div>
        </section>

        <section aria-label="History" className="flex flex-col gap-2">
          <h2 className="text-meta font-medium text-fg-subtle">History</h2>
          <p className="text-sm text-fg-2">
            {history === null
              ? "Looking for Claude Code sessions…"
              : history.sessions === 0
                ? "No Claude Code sessions yet."
                : `Claude Code sessions: ${history.sessions} in ${history.projects} ${history.projects === 1 ? "project" : "projects"}. Pick them up from the start screen.`}
          </p>
        </section>

        <section aria-label="Notifications" className="flex flex-col gap-2">
          <h2 className="text-meta font-medium text-fg-subtle">Notifications</h2>
          <label className="flex items-center gap-2.5 text-sm text-fg-2">
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => {
                setSound(e.target.checked);
                localStorage.setItem(SOUND_KEY, e.target.checked ? "on" : "off");
              }}
              className="size-3.5 accent-ink"
            />
            Play a sound when a thread needs approval and Nok is in the background
          </label>
        </section>

        <div className="flex items-center gap-2">
          <Button onClick={onContinue}>{hasSpaces ? "Continue" : "Continue: add a space"}</Button>
          <Button variant="ghost" onClick={onSkip}>
            Skip for now
          </Button>
        </div>
      </div>
    </div>
  );
}
