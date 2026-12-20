import type { AgentSession, Space } from "@nok/contracts";
import { History } from "lucide-react";
import { age } from "@/lib/time";

interface PickUpProps {
  sessions: AgentSession[];
  space: Space;
  onPick: (session: AgentSession) => void;
}

const repoOf = (space: Space, cwd: string) =>
  space.repos.find((r) => cwd === r.path || cwd.startsWith(`${r.path}/`))?.name ?? "";

export function PickUp({ sessions, space, onPick }: PickUpProps) {
  if (sessions.length === 0) return null;
  return (
    <section aria-label="Pick up" className="flex flex-col gap-1">
      <h2 className="px-2.5 text-meta font-medium text-fg-subtle">Pick up from Claude Code</h2>
      <ul className="flex flex-col">
        {sessions.slice(0, 5).map((s) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => onPick(s)}
              className="flex min-h-8 w-full items-center gap-2.5 rounded-row px-2.5 text-left text-sm transition-colors duration-150 hover:bg-hover"
            >
              <History className="size-3.5 shrink-0 text-fg-muted" strokeWidth={1.75} />
              <span className="flex-1 truncate text-fg-2">{s.title}</span>
              {space.repos.length > 1 && (
                <span className="shrink-0 text-note text-fg-subtle">{repoOf(space, s.cwd)}</span>
              )}
              <span className="shrink-0 font-mono text-kbd text-fg-subtle">{age(s.updatedAt)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ResumeChip({ session, onClear }: { session: AgentSession; onClear: () => void }) {
  return (
    <div className="mb-2 flex items-center gap-2 border-l-2 border-ink py-1 pl-3 text-note text-fg-2">
      <History className="size-3.5 text-fg-muted" strokeWidth={1.75} />
      <span className="min-w-0 truncate">
        Continuing <span className="font-medium text-ink">{session.title}</span> ·{" "}
        {age(session.updatedAt)} ago
      </span>
      <button
        type="button"
        onClick={onClear}
        className="ml-auto text-fg-muted underline-offset-2 hover:text-ink hover:underline"
      >
        Start fresh
      </button>
    </div>
  );
}
