import { activeProfile } from "@nok/client-runtime";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { SidebarRow } from "@nok/ui/components/sidebar-row";
import { Check, ChevronsUpDown, Plus, Settings2, UserRound } from "lucide-react";
import { keyLabels } from "@/shortcuts/registry";
import { getSession, useNok } from "@/state/session";
import { openSettings } from "@/state/ui";

/** Arc-style: one profile at a time, each with its own spaces, memory and git identity. */
export function ProfileSwitcher() {
  const profiles = useNok((s) => s.profiles);
  const current = useNok(activeProfile);
  if (!profiles || !current) return null;
  const session = getSession();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarRow
            icon={<UserRound />}
            label={current.name}
            strong
            trailing={<ChevronsUpDown className="size-3.5 shrink-0 text-fg-4" strokeWidth={2} />}
            aria-label={`Profile: ${current.name}`}
          />
        }
      />
      <DropdownMenuContent side="top" align="start" sideOffset={4} className="w-60">
        {profiles.map((profile, index) => (
          <DropdownMenuItem key={profile.id} onClick={() => session.selectProfile(profile.id)}>
            <span className="min-w-0 flex-1 truncate">{profile.name}</span>
            {profile.id === current.id && <Check aria-label="Current" strokeWidth={2} />}
            {index < 9 && (
              <DropdownMenuShortcut>
                {keyLabels(["mod", "alt", String(index + 1)]).join("")}
              </DropdownMenuShortcut>
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => openSettings("profiles", { newProfile: true })}>
          <Plus strokeWidth={1.75} />
          New profile
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openSettings("profiles")}>
          <Settings2 strokeWidth={1.75} />
          Profile settings
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
