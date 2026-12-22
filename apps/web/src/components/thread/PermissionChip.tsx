import { PERMISSION_MODES, PERMISSION_NAMES, type PermissionMode } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { cn } from "cn";
import {
  Check,
  ChevronDown,
  FastForward,
  FilePen,
  ListChecks,
  type LucideIcon,
  ShieldCheck,
  Zap,
} from "lucide-react";

const MODES: Record<PermissionMode, { icon: LucideIcon; hint: string }> = {
  plan: {
    icon: ListChecks,
    hint: "Reads and plans. You approve the plan before it changes anything.",
  },
  supervised: { icon: ShieldCheck, hint: "Asks before edits and commands." },
  auto_edit: { icon: FilePen, hint: "Edits files without asking; asks before commands." },
  auto: {
    icon: FastForward,
    hint: "Works without asking. A safety check stops risky actions.",
  },
  full_access: { icon: Zap, hint: "Edits and runs anything without asking." },
};

interface PermissionChipProps {
  mode: PermissionMode;
  /** Full access has to ask about the space's folders first. */
  asksTrust: boolean;
  onChange: (mode: PermissionMode) => void;
}

export function PermissionChip({ mode, asksTrust, onChange }: PermissionChipProps) {
  const Icon = MODES[mode].icon;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="quiet" size="chip" />}>
        <Icon
          className={cn("size-3.5", mode === "full_access" && "text-tint-edit")}
          strokeWidth={1.75}
        />
        {PERMISSION_NAMES[mode]}
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={6} className="w-72">
        {PERMISSION_MODES.map((id) => {
          const { icon: ItemIcon, hint } = MODES[id];
          return (
            <DropdownMenuItem key={id} className="py-1.5" onClick={() => onChange(id)}>
              <ItemIcon
                className={cn(id === "full_access" && "text-tint-edit!")}
                strokeWidth={1.75}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm text-ink">{PERMISSION_NAMES[id]}</span>
                <span className="text-sm text-fg-3">
                  {hint}
                  {id === "full_access" && asksTrust && " Asks you to trust this space first."}
                </span>
              </span>
              {id === mode && <Check aria-label="Selected" strokeWidth={2} />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
