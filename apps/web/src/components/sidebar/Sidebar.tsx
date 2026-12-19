import { Plus, Search, SlidersVertical } from "lucide-react";
import type { ReactNode } from "react";
import { FilmGrain } from "@/components/FilmGrain";
import { NokMark } from "@/components/NokMark";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Profile } from "@/lib/demo";
import { ProfileDots } from "./ProfileDots";
import { ProfilePanel } from "./ProfilePanel";
import { SidebarRow } from "./SidebarRow";

interface SidebarProps {
  profiles: Profile[];
  profileIndex: number;
  onProfileChange: (index: number) => void;
  activeSpaceId: string | undefined;
  onSelectSpace: (spaceId: string) => void;
  onNewThread: () => void;
  /** Shown under the current profile's spaces. */
  threads?: ReactNode;
}

export function Sidebar({
  profiles,
  profileIndex,
  onProfileChange,
  activeSpaceId,
  onSelectSpace,
  onNewThread,
  threads,
}: SidebarProps) {
  return (
    <aside className="relative isolate flex max-w-68 flex-[1_1_256px] flex-col px-3 pt-2.5 pb-3.5">
      <FilmGrain />

      <div className="flex h-8 items-center justify-between pr-1 pl-2.5">
        <div className="flex items-center gap-2">
          <NokMark />
          <span className="text-base font-semibold tracking-brand">nok</span>
        </div>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button variant="ghost" size="icon-sm" aria-label="New thread" onClick={onNewThread}>
                <Plus className="size-3.75" strokeWidth={1.75} />
              </Button>
            }
          />
          <TooltipContent side="right">New thread</TooltipContent>
        </Tooltip>
      </div>

      <div className="-mx-3 overflow-hidden">
        <div
          className="flex transition-transform duration-200 ease-nok"
          style={{
            width: `${profiles.length * 100}%`,
            transform: `translateX(-${(profileIndex * 100) / profiles.length}%)`,
          }}
        >
          {profiles.map((profile, i) => (
            <div
              key={profile.id}
              // min-w-0: a long thread title must truncate, not widen the panel.
              className="min-w-0 shrink-0 px-3"
              style={{ flexBasis: `${100 / profiles.length}%` }}
              aria-hidden={i !== profileIndex}
              inert={i !== profileIndex}
            >
              <ProfilePanel
                profile={profile}
                activeSpaceId={activeSpaceId}
                onSelectSpace={onSelectSpace}
                threads={i === profileIndex ? threads : undefined}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-px">
        <ProfileDots profiles={profiles} activeIndex={profileIndex} onSelect={onProfileChange} />
        <SidebarRow icon={<Search />} label="Search" tone="nav" trailing={<Kbd>⌘K</Kbd>} />
        <SidebarRow
          icon={<SlidersVertical />}
          label="Settings"
          tone="nav"
          trailing={<Kbd>⌘,</Kbd>}
        />
      </div>
    </aside>
  );
}
