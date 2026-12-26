import type { Profile, Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { Checkbox } from "@nok/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { StatusMark } from "@nok/ui/components/status-mark";
import { cn } from "cn";
import { FolderGit2, MoreHorizontal, SquarePen, Trash2, UserRound } from "lucide-react";
import { shortPath } from "@/lib/paths";
import { isMulti, type Project } from "@/lib/project-filter";
import { timeAgo } from "@/lib/time";
import { ProjectIcon } from "./ProjectIcon";

/** Where a project lives: its path, or the names of its folders. */
const place = ({ repos }: Space) =>
  repos.length === 1 ? shortPath(repos[0]?.path ?? "") : repos.map((r) => r.name).join(", ");

export function ProjectLine({
  project,
  profiles,
  selected,
  onSelect,
  onOpen,
  onEdit,
  onMove,
  onRemove,
}: {
  project: Project;
  profiles: Profile[];
  selected: boolean;
  onSelect: (on: boolean) => void;
  onOpen: () => void;
  onEdit: () => void;
  onMove: (profileId: string) => void;
  onRemove: () => void;
}) {
  const { space, threads, working, lastAt } = project;
  const profile = profiles.find((p) => p.id === space.profileId);
  const others = profiles.filter((p) => p.id !== space.profileId);
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-row pr-1 pl-2 hover:bg-hover",
        selected && "bg-selected hover:bg-selected",
      )}
    >
      <Checkbox
        aria-label={`Select ${space.name}`}
        checked={selected}
        onCheckedChange={(on) => onSelect(on)}
      />
      <button
        type="button"
        onClick={onOpen}
        title={space.repos.map((r) => shortPath(r.path)).join("\n")}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-row py-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-ink"
      >
        <ProjectIcon space={space} className="size-4 shrink-0 text-fg-3" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-semibold text-fg">{space.name}</span>
            {isMulti(space) && (
              <span className="shrink-0 text-xs text-fg-3">{space.repos.length} folders</span>
            )}
            {working && <StatusMark kind="running" />}
          </span>
          <span className="truncate font-mono text-xs text-fg-3">{place(space)}</span>
        </span>
        {profiles.length > 1 && (
          <span className="w-24 shrink-0 truncate text-xs text-fg-3">{profile?.name}</span>
        )}
        <span className="flex w-20 shrink-0 flex-col text-right text-xs text-fg-3">
          <span>{threads === 1 ? "1 thread" : `${threads} threads`}</span>
          {lastAt !== null && <span>{timeAgo(lastAt)}</span>}
        </span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="quiet" size="icon-sm" aria-label={`${space.name} options`}>
              <MoreHorizontal className="size-4" strokeWidth={1.75} />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuItem onClick={onOpen}>
            <SquarePen /> New thread
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onEdit}>
            <FolderGit2 /> Edit name and folders
          </DropdownMenuItem>
          {others.length > 0 && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <UserRound /> Move to profile
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {others.map((p) => (
                  <DropdownMenuItem key={p.id} onClick={() => onMove(p.id)}>
                    {p.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          <DropdownMenuItem onClick={onRemove}>
            <Trash2 /> Remove
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
