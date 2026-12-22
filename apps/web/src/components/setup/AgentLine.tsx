import type { AgentStatus } from "@nok/contracts";
import { Skeleton } from "@nok/ui/components/skeleton";
import { Check, CircleAlert } from "lucide-react";
import { isReady } from "@/lib/agents";
import { CopyCommand } from "./CopyCommand";

/** One agent on a row: ready, or what's missing and the command that fixes it. */
export function AgentLine({ name, status }: { name: string; status: AgentStatus | null }) {
  const ready = isReady(status);
  const Icon = ready ? Check : CircleAlert;
  return (
    <li className="flex flex-col rounded-row px-2 py-1">
      <div className="flex min-h-6 items-center gap-2 text-sm">
        {status ? (
          <Icon aria-hidden="true" className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
        ) : (
          <Skeleton className="size-4" />
        )}
        <span className="text-fg-2">{name}</span>
        {status?.version && <span className="font-mono text-xs text-fg-3">{status.version}</span>}
        <span className="ml-auto shrink-0 text-xs text-fg-3">
          {status === null ? (
            <Skeleton className="h-3 w-24" />
          ) : ready ? (
            `Signed in${status.plan ? ` · ${status.plan}` : ""}`
          ) : (
            status.message
          )}
        </span>
      </div>
      {status?.fix && (
        <div className="pl-6">
          <CopyCommand command={status.fix} />
        </div>
      )}
    </li>
  );
}
