import { activeProfile } from "@nok/client-runtime";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { Check, ChevronDown, Plus, Settings2 } from "lucide-react";
import { keyLabels } from "@/shortcuts/registry";
import { getSession, useNok } from "@/state/session";
import { openSettings } from "@/state/ui";

/** The profile's name, and the menu behind it. `shown` runs ahead of the active one mid-swipe. */
export function ProfileSwitcher({ shown }: { shown: string }) {
  const profiles = useNok((s) => s.profiles);
  const current = useNok(activeProfile);
  if (!profiles || !current) return null;
  const session = getSession();
  const name = (profiles.find((p) => p.id === shown) ?? current).name;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={`Profile: ${name}`}
            className="flex h-control min-w-0 items-center gap-1 rounded-control px-1.5 text-sm font-semibold text-fg outline-none hover:bg-hover focus-visible:bg-hover aria-expanded:bg-hover"
          >
            <span className="truncate">{name}</span>
            <ChevronDown className="size-3 shrink-0 text-fg-3" strokeWidth={2} />
          </button>
        }
      />
      <DropdownMenuContent align="start" sideOffset={4} className="w-60">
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
