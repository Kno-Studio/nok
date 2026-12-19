import { ArrowLeftRight, CircleHelp, History } from "lucide-react";
import type { StartItem } from "@/lib/demo";

const icons = { resume: History, explain: CircleHelp, impact: ArrowLeftRight } as const;

/** "Pick up or start from": recent sessions to resume and suggested first questions. */
export function StartList({ items }: { items: StartItem[] }) {
  return (
    <div className="mt-11 flex flex-col gap-0.5">
      <span className="pb-1.5 text-caption text-fg-subtle">Pick up or start from</span>
      {items.map((item) => {
        const Icon = icons[item.kind];
        return (
          <button
            key={item.id}
            type="button"
            className="-mx-2 flex min-h-8.5 items-center gap-2.5 rounded-row px-2 py-1.5 text-left text-fg-2 transition-colors duration-150 ease-out hover:bg-hover hover:text-ink"
          >
            <Icon aria-hidden="true" className="size-3.25 text-fg-subtle" strokeWidth={1.75} />
            <span className="flex-1 truncate text-sm">{item.label}</span>
            <span className="font-mono text-meta whitespace-nowrap text-fg-subtle">
              {item.meta}
            </span>
          </button>
        );
      })}
    </div>
  );
}
