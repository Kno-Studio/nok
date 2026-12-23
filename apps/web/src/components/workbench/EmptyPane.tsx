import { Button } from "@nok/ui/components/button";
import { EmptyState } from "@nok/ui/components/empty-state";
import type { ToolPane } from "@/lib/layout";
import { TOOL_INFO } from "@/lib/tools";
import { OPENABLE, openTool } from "./open-tool";

/** A pane without tabs offers what it can hold. */
export function EmptyPane({ pane }: { pane: ToolPane }) {
  const tools = OPENABLE.filter((tool) => pane.tools.includes(tool));
  if (tools.length === 0) {
    return <EmptyState title="No open files">Files you open show here.</EmptyState>;
  }
  return (
    <EmptyState
      title="No open tabs"
      action={
        <div className="flex flex-wrap justify-center gap-2">
          {tools.map((tool) => {
            const { icon: Icon, label } = TOOL_INFO[tool];
            return (
              <Button key={tool} variant="soft" onClick={() => openTool(tool)}>
                <Icon className="size-3.5" strokeWidth={1.75} /> {label}
              </Button>
            );
          })}
        </div>
      }
    />
  );
}
