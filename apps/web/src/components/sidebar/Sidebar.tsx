import { activeSpace, type ThreadState } from "@nok/client-runtime";
import { Button } from "@nok/ui/components/button";
import { SidebarRow } from "@nok/ui/components/sidebar-row";
import { Skeleton } from "@nok/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import { FolderPlus, Search, Settings, SquarePen } from "lucide-react";
import { useMemo } from "react";
import { NokMark } from "@/components/NokMark";
import { useProfileSpaces } from "@/hooks/useProfileSpaces";
import { Keys } from "@/shortcuts/Keys";
import { getSession, useNok } from "@/state/session";
import { openSettings, ui } from "@/state/ui";
import { ProfileSwitcher } from "./ProfileSwitcher";
import { SpaceGroup } from "./SpaceGroup";

export function Sidebar() {
  const spaces = useProfileSpaces();
  const threads = useNok((s) => s.threads);
  const activeSpaceId = useNok((s) => activeSpace(s)?.id ?? null);
  const activeThreadId = useNok((s) => s.activeThreadId);

  const bySpace = useMemo(() => {
    const map = new Map<string, ThreadState[]>();
    for (const id of threads.order) {
      const thread = threads.byId[id];
      if (!thread?.spaceId) continue;
      map.set(thread.spaceId, [...(map.get(thread.spaceId) ?? []), thread]);
    }
    return map;
  }, [threads]);

  const newThread = () => {
    getSession().openThread(null);
    ui.set({ view: "thread", resume: null });
  };

  return (
    <aside aria-label="Sidebar" className="flex h-full min-w-0 flex-col bg-raised px-2 pb-2">
      <div className="flex h-header shrink-0 items-center justify-between pr-1 pl-2">
        <div className="flex items-center gap-2">
          <NokMark />
          <span className="text-base font-semibold">nok</span>
        </div>
        {spaces && spaces.length > 0 && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button variant="ghost" size="icon-sm" aria-label="New thread" onClick={newThread}>
                  <SquarePen className="size-4" strokeWidth={1.75} />
                </Button>
              }
            />
            <TooltipContent side="right">
              New thread <Keys id="new-thread" />
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      <ProfileSwitcher />
      <nav aria-label="Spaces" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pt-2">
        {spaces === null ? (
          <div className="flex flex-col gap-2 px-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-32" />
          </div>
        ) : (
          spaces.map((space) => (
            <SpaceGroup
              key={space.id}
              space={space}
              threads={bySpace.get(space.id) ?? []}
              active={space.id === activeSpaceId}
              activeThreadId={activeThreadId}
            />
          ))
        )}
        {spaces !== null && (
          <SidebarRow
            icon={<FolderPlus />}
            label="New space"
            onClick={() => ui.set({ spaceDialog: { open: true } })}
          />
        )}
      </nav>

      <div className="flex shrink-0 flex-col gap-px pt-2">
        <SidebarRow
          icon={<Search />}
          label="Search"
          trailing={<Keys id="palette" />}
          onClick={() => ui.set({ paletteOpen: true })}
        />
        <SidebarRow
          icon={<Settings />}
          label="Settings"
          trailing={<Keys id="settings" />}
          onClick={() => openSettings()}
        />
      </div>
    </aside>
  );
}
