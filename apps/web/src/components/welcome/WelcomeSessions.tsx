import { type AgentSession, agentApp } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { FolderOpen } from "lucide-react";
import { SessionRow } from "@/components/thread/PickUp";
import { openAndPickUp, openFolder } from "@/state/projects";
import { getSession } from "@/state/session";

const folderName = (path: string) => path.split(/[\\/]/).findLast(Boolean) ?? path;

/** The agents' newest sessions from every project. Picking one opens its project. */
export function WelcomeSessions({ sessions }: { sessions: AgentSession[] | null }) {
  return (
    <div className="flex flex-col items-start gap-4">
      {sessions === null ? (
        <Loading label="Loading recent sessions" className="w-full">
          <SkeletonRows rows={6} icon meta />
        </Loading>
      ) : sessions.length === 0 ? (
        <p className="px-2 text-sm text-fg-3">
          No sessions from {agentApp("claude")} or {agentApp("codex")} yet.
        </p>
      ) : (
        <ul aria-label="Recent sessions" className="flex w-full flex-col">
          {sessions.map((s) => (
            <li key={`${s.agent}:${s.id}`}>
              <SessionRow
                session={s}
                place={folderName(s.cwd)}
                onPick={(picked) => getSession().run(openAndPickUp(picked))}
              />
            </li>
          ))}
        </ul>
      )}
      <Button variant="soft" onClick={() => void openFolder()}>
        <FolderOpen className="size-3.5" strokeWidth={1.75} />
        Open a folder
      </Button>
    </div>
  );
}
