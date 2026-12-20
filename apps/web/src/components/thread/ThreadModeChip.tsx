import type { ThreadMode } from "@nok/contracts";
import { Check, ChevronDown, GitBranch, Laptop } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const MODES: Record<ThreadMode, { label: string; hint: string; icon: typeof Laptop }> = {
  local: { label: "Local", hint: "Edits your checkout, on its current branch", icon: Laptop },
  worktree: {
    label: "Worktree",
    hint: "Edits a separate checkout on a new nok/ branch",
    icon: GitBranch,
  },
};

interface ThreadModeChipProps {
  mode: ThreadMode;
  /** Unset once the thread has started: the mode can't change then. */
  onChange?: (mode: ThreadMode) => void;
}

/** Where the thread edits files: your checkout (Local) or a worktree of its own. */
export function ThreadModeChip({ mode, onChange }: ThreadModeChipProps) {
  const { label, icon: Icon, hint } = MODES[mode];
  const face = (
    <>
      <span className="flex [&_svg]:size-3.25">
        <Icon strokeWidth={1.75} />
      </span>
      {label}
    </>
  );
  if (!onChange) {
    return (
      <span
        title={hint}
        className="inline-flex h-6 items-center gap-1.5 px-1 text-xs text-fg-muted"
      >
        {face}
      </span>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="quiet" size="chip" />}>
        {face}
        <ChevronDown aria-hidden="true" className="size-2.75 opacity-70" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={6} className="w-72">
        {(Object.keys(MODES) as ThreadMode[]).map((key) => {
          const m = MODES[key];
          return (
            <DropdownMenuItem key={key} className="h-auto py-1.5" onClick={() => onChange(key)}>
              <m.icon strokeWidth={1.75} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm text-ink">{m.label}</span>
                <span className="text-note text-fg-muted">{m.hint}</span>
              </span>
              {key === mode && <Check aria-label="Selected" strokeWidth={2} />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
