import { type AccessMode, PERMISSION_NAMES, type Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { SettingRow } from "@nok/ui/components/setting-group";
import { Check, ChevronDown } from "lucide-react";
import { PermissionItems } from "@/components/thread/PermissionItems";
import { getSession, useNok } from "@/state/session";

/** What new threads in one space start with, when it differs from the default. */
export function SpaceDefaultMode({ space }: { space: Space }) {
  const fallback = useNok((s) => s.defaultPermission);
  const own = useNok((s) => s.spacePermissions[space.id]) ?? null;
  const trusted = space.repos.length > 0 && space.repos.every((r) => r.trusted);
  const set = (mode: AccessMode | null) => getSession().setSpacePermission(space.id, mode);
  const held = (own ?? fallback) === "full_access" && !trusted;
  return (
    <SettingRow
      label="New threads start in"
      hint={held ? "Supervised until you trust every folder below." : undefined}
      control={
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="soft" />}
            aria-label={`New threads in ${space.name} start in`}
          >
            {own ? PERMISSION_NAMES[own] : `Default (${PERMISSION_NAMES[fallback]})`}
            <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuItem onClick={() => set(null)}>
              <span className="flex-1">Default ({PERMISSION_NAMES[fallback]})</span>
              {own === null && <Check aria-label="Selected" strokeWidth={2} />}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <PermissionItems selected={own} onPick={set} />
          </DropdownMenuContent>
        </DropdownMenu>
      }
    />
  );
}
