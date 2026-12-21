import { activeSpace, type ThreadState } from "@nok/client-runtime";
import { Button } from "@nok/ui/components/button";
import { SidebarRow } from "@nok/ui/components/sidebar-row";
import { Skeleton } from "@nok/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@nok/ui/components/tooltip";
import { FolderPlus, Search, Settings, SquarePen } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { NokMark } from "@/components/NokMark";
import { useProfileSpaces } from "@/hooks/useProfileSpaces";
import { Keys } from "@/shortcuts/Keys";
import { getSession, useNok } from "@/state/session";
import { openSettings, showNewThread, ui } from "@/state/ui";
import { ProfileSwitcher } from "./ProfileSwitcher";
import { SpaceGroup } from "./SpaceGroup";

function IconAction({
  label,
  hint,
  onClick,
  children,
}: {
  label: string;
  hint?: ReactNode;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="quiet" size="icon-sm" aria-label={label} onClick={onClick}>
            {children}
          </Button>
        }
      />
      <TooltipContent side="top">
        {label} {hint}
      </TooltipContent>
    </Tooltip>
  );
}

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

  const addSpace = () => ui.set({ spaceDialog: { open: true } });

  return (
    <aside aria-label="Sidebar" className="flex h-full min-w-0 flex-col bg-raised">
      <div className="app-drag flex h-header shrink-0 items-center gap-2 pl-toggle-inset">
        <NokMark size={14} />
        <span className="text-sm font-semibold">nok</span>
      </div>
      <div className="flex shrink-0 flex-col gap-px px-2">
        <SidebarRow
          icon={<SquarePen strokeWidth={1.75} />}
          label="New thread"
          trailing={<Keys id="new-thread" />}
          disabled={!spaces?.length}
          onClick={() => {
            getSession().openThread(null);
            showNewThread();
          }}
        />
        <SidebarRow
          icon={<Search strokeWidth={1.75} />}
          label="Search"
          trailing={<Keys id="palette" />}
          onClick={() => ui.set({ paletteOpen: true })}
        />
      </div>

      <div className="flex shrink-0 items-center justify-between pt-4 pr-3 pb-1 pl-4">
        <h2 className="text-xs text-fg-3">Spaces</h2>
        <IconAction label="New space" onClick={addSpace}>
          <FolderPlus className="size-3.5" strokeWidth={1.75} />
        </IconAction>
      </div>
      <nav
        aria-label="Spaces"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pb-4"
      >
        {spaces === null ? (
          <div className="flex flex-col gap-2 px-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-32" />
          </div>
        ) : spaces.length === 0 ? (
          <SidebarRow
            icon={<FolderPlus strokeWidth={1.75} />}
            label="Add space"
            onClick={addSpace}
          />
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
      </nav>

      <div className="flex shrink-0 items-center gap-1 p-2">
        <ProfileSwitcher />
        <IconAction label="Settings" hint={<Keys id="settings" />} onClick={() => openSettings()}>
          <Settings className="size-4" strokeWidth={1.75} />
        </IconAction>
      </div>
    </aside>
  );
}
