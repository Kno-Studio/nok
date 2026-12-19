import type { Space } from "@nok/contracts";
import { Plus, Search, SlidersVertical } from "lucide-react";
import type { ReactNode } from "react";
import { NokMark } from "@/components/NokMark";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarRow } from "./SidebarRow";
import { SpaceRow } from "./SpaceRow";

interface SidebarProps {
  /** null while the first list loads. */
  spaces: Space[] | null;
  activeSpaceId: string | undefined;
  onSelectSpace: (spaceId: string) => void;
  onNewSpace: () => void;
  onRenameSpace: (space: Space, name: string) => void;
  onEditRepos: (space: Space) => void;
  onRemoveSpace: (space: Space) => void;
  onNewThread: () => void;
  /** The active space's threads; the empty note shows when this is missing. */
  threads?: ReactNode;
}

export function Sidebar({
  spaces,
  activeSpaceId,
  onSelectSpace,
  onNewSpace,
  onRenameSpace,
  onEditRepos,
  onRemoveSpace,
  onNewThread,
  threads,
}: SidebarProps) {
  return (
    <aside className="relative isolate flex max-w-68 min-w-0 flex-[1_1_256px] flex-col px-3 pt-2.5 pb-3.5">
      <div className="flex h-8 items-center justify-between pr-1 pl-2.5">
        <div className="flex items-center gap-2">
          <NokMark />
          <span className="text-base font-semibold tracking-brand">nok</span>
        </div>
        {spaces && spaces.length > 0 && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="New thread"
                  onClick={onNewThread}
                >
                  <Plus className="size-3.75" strokeWidth={1.75} />
                </Button>
              }
            />
            <TooltipContent side="right">New thread</TooltipContent>
          </Tooltip>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-baseline justify-between px-2.5 pt-5.5 pb-2">
          <span className="text-xs font-semibold text-ink">Spaces</span>
        </div>
        <nav aria-label="Spaces" className="flex flex-col gap-px">
          {spaces?.map((space) => (
            <SpaceRow
              key={space.id}
              space={space}
              active={space.id === activeSpaceId}
              onSelect={() => onSelectSpace(space.id)}
              onRename={(name) => onRenameSpace(space, name)}
              onEditRepos={() => onEditRepos(space)}
              onRemove={() => onRemoveSpace(space)}
            />
          ))}
          <SidebarRow icon={<Plus />} label="New space" tone="muted" onClick={onNewSpace} />
        </nav>
        {spaces && spaces.length > 0 && (
          <div className="flex flex-col gap-1.5 px-2.5 pt-6">
            <span className="text-meta text-fg-subtle">Threads</span>
            {threads ?? <p className="text-note text-fg-muted">No threads in this space yet.</p>}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-px pt-2">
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
