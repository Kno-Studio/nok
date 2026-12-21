import type { AgentId } from "@nok/contracts";
import { cn } from "cn";
import { useUi } from "@/state/ui";
import { UsageMeter } from "./UsageMeter";

/**
 * Where you are, on the row that is also the window's title bar. The pane toggles float over its
 * ends, so it makes room for one whenever the pane beside it is closed.
 */
export function ThreadHeader({
  place,
  title,
  agent,
}: {
  place: string;
  title: string;
  agent: AgentId;
}) {
  const sidebarOpen = useUi((s) => s.sidebarOpen);
  const workbenchOpen = useUi((s) => s.workbenchOpen);
  return (
    <header
      className={cn(
        "app-drag flex h-header shrink-0 items-center gap-2 text-sm transition-[padding] duration-200 ease-out",
        sidebarOpen ? "pl-4" : "pl-toggle-inset",
        workbenchOpen ? "pr-4" : "pr-toggle",
      )}
    >
      <span className="max-w-40 shrink-0 truncate text-fg-3">{place}</span>
      <span aria-hidden="true" className="text-fg-4">
        /
      </span>
      <span className="truncate font-semibold text-fg">{title}</span>
      <UsageMeter agent={agent} />
    </header>
  );
}
