import type { ThreadState } from "@nok/client-runtime";
import type { Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { SidebarRow } from "@nok/ui/components/sidebar-row";
import { FolderPlus, ListFilter, SquarePen } from "lucide-react";
import { Keys } from "@/shortcuts/Keys";
import { openFolder } from "@/state/projects";
import { getSession } from "@/state/session";
import { openProjects, showNewThread } from "@/state/ui";
import { SpaceGroup } from "./SpaceGroup";

interface ProfilePageProps {
  spaces: Space[];
  threadsBySpace: Map<string, ThreadState[]>;
  activeSpaceId: string | null;
  activeThreadId: string | null;
}

/** One profile's side of the sidebar: its projects and spaces, each with its threads. */
export function ProfilePage({
  spaces,
  threadsBySpace,
  activeSpaceId,
  activeThreadId,
}: ProfilePageProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 px-2">
        <SidebarRow
          className="pl-3"
          icon={<SquarePen strokeWidth={1.75} />}
          label="New thread"
          trailing={<Keys id="new-thread" />}
          disabled={spaces.length === 0}
          onClick={() => {
            getSession().openThread(null);
            showNewThread();
          }}
        />
      </div>
      <div className="flex shrink-0 items-center justify-between pt-3 pr-3 pb-1 pl-5">
        <h2 className="text-xs text-fg-3">Projects</h2>
        <Button
          variant="quiet"
          size="icon-sm"
          aria-label="Manage projects"
          title="Manage projects"
          className="ml-auto"
          onClick={openProjects}
        >
          <ListFilter className="size-3.5" strokeWidth={1.75} />
        </Button>
        <Button
          variant="quiet"
          size="icon-sm"
          aria-label="Open folder"
          title="Open folder"
          onClick={() => void openFolder()}
        >
          <FolderPlus className="size-3.5" strokeWidth={1.75} />
        </Button>
      </div>
      <nav
        aria-label="Projects"
        className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-2 pb-4"
      >
        {spaces.length === 0 ? (
          <SidebarRow
            className="pl-3"
            icon={<FolderPlus strokeWidth={1.75} />}
            label="Open folder"
            trailing={<Keys id="open-folder" />}
            onClick={() => void openFolder()}
          />
        ) : (
          spaces.map((space) => (
            <SpaceGroup
              key={space.id}
              space={space}
              threads={threadsBySpace.get(space.id) ?? []}
              active={space.id === activeSpaceId}
              activeThreadId={activeThreadId}
            />
          ))
        )}
      </nav>
    </div>
  );
}
