import { ACCESS_MODES, type AccessMode, PERMISSION_NAMES } from "@nok/contracts";
import { DropdownMenuItem } from "@nok/ui/components/dropdown-menu";
import { cn } from "cn";
import { Check, FastForward, FilePen, type LucideIcon, ShieldCheck, Zap } from "lucide-react";

const MODE_ICONS: Record<AccessMode, LucideIcon> = {
  supervised: ShieldCheck,
  auto_edit: FilePen,
  auto: FastForward,
  full_access: Zap,
};

export const PERMISSION_HINTS: Record<AccessMode, string> = {
  supervised: "Asks before edits and commands.",
  auto_edit: "Edits files without asking; asks before commands.",
  auto: "Works without asking. A safety check stops risky actions.",
  full_access: "Edits and runs anything without asking.",
};

interface PermissionItemsProps {
  selected: AccessMode | null;
  fullAccessNote?: string;
  onPick: (mode: AccessMode) => void;
}

/** The modes, with what each does, inside a menu. */
export function PermissionItems({ selected, fullAccessNote, onPick }: PermissionItemsProps) {
  return ACCESS_MODES.map((id) => {
    const Icon = MODE_ICONS[id];
    return (
      <DropdownMenuItem key={id} className="py-1.5" onClick={() => onPick(id)}>
        <Icon className={cn(id === "full_access" && "text-tint-edit!")} strokeWidth={1.75} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm text-ink">{PERMISSION_NAMES[id]}</span>
          <span className="text-sm text-fg-3">
            {PERMISSION_HINTS[id]}
            {id === "full_access" && fullAccessNote && ` ${fullAccessNote}`}
          </span>
        </span>
        {id === selected && <Check aria-label="Selected" strokeWidth={2} />}
      </DropdownMenuItem>
    );
  });
}
