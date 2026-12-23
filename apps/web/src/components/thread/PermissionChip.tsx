import type { AccessMode } from "@nok/contracts";
import { PERMISSION_NAMES } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { modalOpen } from "@/lib/dialogs";
import { useShortcuts } from "@/shortcuts/useShortcuts";
import { PermissionItems } from "./PermissionItems";

interface PermissionChipProps {
  mode: AccessMode;
  /** Full access has to ask about the space's folders first. */
  asksTrust: boolean;
  onChange: (mode: AccessMode) => void;
}

export function PermissionChip({ mode, asksTrust, onChange }: PermissionChipProps) {
  const [open, setOpen] = useState(false);
  useShortcuts({
    permissions: () => {
      if (modalOpen()) return false;
      setOpen((was) => !was);
    },
  });
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={<Button variant="quiet" size="chip" />}
        aria-keyshortcuts="Meta+Shift+A"
      >
        <span className={cn(mode === "full_access" && "text-tint-edit")}>
          {PERMISSION_NAMES[mode]}
        </span>
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={6} className="w-72">
        <PermissionItems
          selected={mode}
          fullAccessNote={asksTrust ? "Asks you to trust this space first." : undefined}
          onPick={onChange}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
