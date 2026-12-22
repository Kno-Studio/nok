import type { AgentSession, Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { History } from "lucide-react";
import { AGENT_APPS } from "@/lib/agents";
import { age } from "@/lib/time";

interface PickUpProps {
  /** Null while they load. */
  sessions: AgentSession[] | null;
  space: Space;
  onPick: (session: AgentSession) => void;
}

const repoOf = (space: Space, cwd: string) =>
  space.repos.find((r) => cwd === r.path || cwd.startsWith(`${r.path}/`))?.name ?? "";

export function PickUp({ sessions, space, onPick }: PickUpProps) {
  if (sessions === null) {
    return (
      <Loading label="Loading recent sessions" className="pt-5">
        <SkeletonRows rows={3} icon meta />
      </Loading>
    );
  }
  if (sessions.length === 0) return null;
  return (
    <section aria-label="Pick up" className="flex flex-col gap-1">
      <h2 className="px-2 text-xs text-fg-3">Pick up a recent session</h2>
      <ul className="flex flex-col">
        {sessions.slice(0, 6).map((s) => (
          <li key={`${s.agent}:${s.id}`}>
            <button
              type="button"
              onClick={() => onPick(s)}
              className="flex h-row w-full items-center gap-2 rounded-row px-2 text-left text-sm transition-colors hover:bg-hover"
            >
              <History className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
              <span className="flex-1 truncate text-fg-2">{s.title}</span>
              <span className="shrink-0 text-xs text-fg-3">{AGENT_APPS[s.agent]}</span>
              {space.repos.length > 1 && (
                <span className="shrink-0 text-xs text-fg-3">{repoOf(space, s.cwd)}</span>
              )}
              <span className="shrink-0 font-mono text-xs text-fg-3">{age(s.updatedAt)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ResumeChip({ session, onClear }: { session: AgentSession; onClear: () => void }) {
  return (
    <NoticeRow
      actions={
        <Button variant="ghost" onClick={onClear}>
          Start fresh
        </Button>
      }
    >
      Continuing <span className="font-semibold text-fg">{session.title}</span> ·{" "}
      {age(session.updatedAt)} ago
    </NoticeRow>
  );
}
