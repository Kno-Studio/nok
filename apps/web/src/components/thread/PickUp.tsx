import { type AgentSession, agentApp, type Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { History } from "lucide-react";
import { repoHolding } from "@/lib/paths";
import { age } from "@/lib/time";

interface PickUpProps {
  /** Null while they load. */
  sessions: AgentSession[] | null;
  space: Space;
  onPick: (session: AgentSession) => void;
}

/** Clears the moving scene from behind the list, with soft edges. */
const CLEARING =
  "relative isolate before:absolute before:-inset-x-8 before:-inset-y-4 before:-z-10 before:bg-canvas before:blur-xl";

const repoOf = (space: Space, cwd: string) => repoHolding(space, cwd)?.name ?? "";

/** An agent's own session, to carry on in Nok. */
export function SessionRow({
  session,
  place,
  onPick,
}: {
  session: AgentSession;
  /** The folder it ran in, where that isn't clear. */
  place?: string;
  onPick: (session: AgentSession) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(session)}
      className="flex h-row w-full items-center gap-2 rounded-row px-2 text-left text-sm transition-colors hover:bg-hover"
    >
      <History className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
      <span className="flex-1 truncate text-fg-2">{session.title}</span>
      <span className="shrink-0 text-xs text-fg-3">{agentApp(session.agent)}</span>
      {place && <span className="max-w-40 shrink-0 truncate text-xs text-fg-3">{place}</span>}
      <span className="shrink-0 font-mono text-xs text-fg-3">{age(session.updatedAt)}</span>
    </button>
  );
}

export function PickUp({ sessions, space, onPick }: PickUpProps) {
  if (sessions === null) {
    return (
      <Loading label="Loading recent sessions" className={`${CLEARING} pt-5`}>
        <SkeletonRows rows={3} icon meta />
      </Loading>
    );
  }
  if (sessions.length === 0) return null;
  return (
    <section aria-label="Pick up" className={`${CLEARING} flex flex-col gap-1`}>
      <h2 className="px-2 text-xs text-fg-3">Pick up a recent session</h2>
      <ul className="flex flex-col">
        {sessions.slice(0, 6).map((s) => (
          <li key={`${s.agent}:${s.id}`}>
            <SessionRow
              session={s}
              place={space.repos.length > 1 ? repoOf(space, s.cwd) : undefined}
              onPick={onPick}
            />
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
