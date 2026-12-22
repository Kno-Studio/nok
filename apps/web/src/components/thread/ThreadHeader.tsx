import type { AgentId } from "@nok/contracts";
import { Skeleton } from "@nok/ui/components/skeleton";
import { cn } from "cn";
import { NokMark } from "@/components/NokMark";
import { useAppearance } from "@/state/appearance";
import { getSession } from "@/state/session";
import { useUi } from "@/state/ui";
import { UsageMeter } from "./UsageMeter";

/**
 * Where you are, on the row that is also the window's title bar. The pane toggles float over its
 * ends, so it makes room for one whenever the pane beside it is closed.
 */
export function ThreadHeader({
  place,
  parent,
  title,
  agent,
}: {
  place: string;
  /** The main thread, when this is one its agent started. */
  parent?: { id: string; title: string };
  /** Empty while the thread loads. */
  title: string;
  agent: AgentId;
}) {
  const sidebarOpen = useUi((s) => s.sidebarOpen);
  const workbenchOpen = useUi((s) => s.workbenchOpen);
  const flipped = useAppearance((a) => a.sidebarSide === "right");
  const [startOpen, endOpen] = flipped
    ? [workbenchOpen, sidebarOpen]
    : [sidebarOpen, workbenchOpen];
  return (
    <header
      className={cn(
        "app-drag @container/header flex h-header shrink-0 items-center gap-2 text-sm transition-[padding] duration-200 ease-out",
        startOpen ? "pl-4" : "pl-toggle-inset",
        endOpen ? "pr-4" : "pr-toggle",
      )}
    >
      {!sidebarOpen && <NokMark size={14} />}
      <span className="max-w-40 min-w-12 shrink-[99] truncate text-fg-3">{place}</span>
      <span aria-hidden="true" className="text-fg-4">
        /
      </span>
      {parent && (
        <>
          <button
            type="button"
            onClick={() => getSession().openThread(parent.id)}
            title={parent.title}
            className="max-w-60 min-w-12 shrink-[9999] truncate rounded-control text-fg-3 outline-none hover:text-fg focus-visible:text-fg"
          >
            {parent.title}
          </button>
          <span aria-hidden="true" className="text-fg-4">
            /
          </span>
        </>
      )}
      {title ? (
        <span className="min-w-0 truncate font-semibold text-fg" title={title}>
          {title}
        </span>
      ) : (
        <Skeleton className="h-3 w-40" />
      )}
      <UsageMeter agent={agent} />
    </header>
  );
}
