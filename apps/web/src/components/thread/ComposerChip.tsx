import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function ComposerChip({
  icon,
  label,
  hint,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            className="inline-flex min-h-7 cursor-default items-center gap-1.5 rounded-control text-note text-fg-muted outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
          />
        }
      >
        <span className="flex [&_svg]:size-3.25">{icon}</span>
        {label}
      </TooltipTrigger>
      <TooltipContent side="top">{hint}</TooltipContent>
    </Tooltip>
  );
}
