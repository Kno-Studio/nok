import type { ThreadState } from "@nok/client-runtime";
import type { Space } from "@nok/contracts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { Reveal } from "@nok/ui/components/reveal";
import { SidebarGroup } from "@nok/ui/components/sidebar-group";
import { SidebarMeta, SidebarRow } from "@nok/ui/components/sidebar-row";
import { TreeRow } from "@nok/ui/components/tree-row";
import { cn } from "cn";
import { ChevronRight, FolderGit2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ProjectIcon } from "@/components/projects/ProjectIcon";
import { shortPath } from "@/lib/paths";
import { isMulti } from "@/lib/project-filter";
import { getSession, useNok } from "@/state/session";
import { showNewThread, toggleSpaceCollapsed, ui, useUi } from "@/state/ui";
import { ThreadFamily } from "./ThreadFamily";

interface SpaceGroupProps {
  space: Space;
  threads: ThreadState[];
  active: boolean;
  activeThreadId: string | null;
}

const SHOWN = 8;

/** The newest threads, plus any older one that is open, busy or unread. */
const worthShowing = (activeId: string | null) => (t: ThreadState, index: number) =>
  index < SHOWN || t.id === activeId || t.status !== "idle" || t.unread;

/** A space as an Arc-style group: header row, then its threads, collapsible. */
export function SpaceGroup({ space, threads, active, activeThreadId }: SpaceGroupProps) {
  const collapsed = useUi((s) => s.collapsed[space.id] === true);
  const [renaming, setRenaming] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // The closing menu would pull focus back to its trigger, so rename waits until it has closed.
  const renameNext = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  const session = getSession();
  // An open sub-thread keeps the thread it belongs to on the list.
  const openMainId = useNok(
    (s) => s.threads.byId[activeThreadId ?? ""]?.parent?.id ?? activeThreadId,
  );

  useEffect(() => {
    if (!renaming) return;
    const id = setTimeout(() => field.current?.select(), 0);
    return () => clearTimeout(id);
  }, [renaming]);

  const shown = showAll ? threads : threads.filter(worthShowing(openMainId));
  const hidden = threads.length - shown.length;

  const newThread = () => {
    session.selectSpace(space.id);
    showNewThread();
  };

  const finishRename = (value: string) => {
    setRenaming(false);
    const name = value.trim();
    if (name && name !== space.name) {
      session.updateSpace({ spaceId: space.id, name }).catch(() => {});
    }
  };

  return (
    <SidebarGroup aria-label={space.name} open={!collapsed} className="gap-0">
      {renaming ? (
        <input
          ref={field}
          aria-label="Name"
          defaultValue={space.name}
          maxLength={80}
          onBlur={(e) => finishRename(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") finishRename(e.currentTarget.value);
            if (e.key === "Escape") setRenaming(false);
          }}
          className="h-row w-full rounded-row bg-selected pr-2 pl-8 text-sm font-semibold text-fg outline-none"
        />
      ) : (
        <div className="group relative">
          <SidebarRow
            strong
            aria-expanded={!collapsed}
            onClick={() => toggleSpaceCollapsed(space.id)}
            title={space.repos.map((r) => shortPath(r.path)).join("\n")}
            icon={
              // What kind of project it is; the arrow that folds it takes its place on hover.
              <>
                <ProjectIcon
                  space={space}
                  className="group-focus-within:hidden group-hover:hidden"
                />
                <ChevronRight
                  strokeWidth={2}
                  className={cn(
                    "hidden transition-transform group-focus-within:block group-hover:block",
                    !collapsed && "rotate-90",
                  )}
                />
              </>
            }
            label={space.name}
            trailing={
              isMulti(space) && (
                <SidebarMeta
                  className={cn(
                    "font-normal group-focus-within:opacity-0 group-hover:opacity-0",
                    menuOpen && "opacity-0",
                  )}
                >
                  <span className="sr-only">, </span>
                  {space.repos.length}
                  <span className="sr-only"> folders</span>
                </SidebarMeta>
              )
            }
            className={cn(
              "group-focus-within:pr-16 group-hover:pr-16",
              menuOpen && "pr-16",
              active && "text-fg",
            )}
          />
          <div
            className={cn(
              "absolute top-0 right-1 flex h-row items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100",
              menuOpen && "opacity-100",
            )}
          >
            <DropdownMenu
              open={menuOpen}
              onOpenChange={setMenuOpen}
              onOpenChangeComplete={(open) => {
                if (!open && renameNext.current) {
                  renameNext.current = false;
                  setRenaming(true);
                }
              }}
            >
              <DropdownMenuTrigger
                aria-label={`${space.name} options`}
                className="flex size-6 items-center justify-center rounded-control text-fg-3 hover:bg-hover hover:text-fg"
              >
                <MoreHorizontal className="size-4" strokeWidth={1.75} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" finalFocus={() => !renameNext.current}>
                <DropdownMenuItem onClick={() => (renameNext.current = true)}>
                  <Pencil /> Rename
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => ui.set({ spaceDialog: { open: true, space } })}>
                  <FolderGit2 /> Edit folders
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => ui.set({ removingSpace: space })}>
                  <Trash2 /> Remove
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button
              type="button"
              aria-label={`New thread in ${space.name}`}
              onClick={newThread}
              className="flex size-6 items-center justify-center rounded-control text-fg-3 hover:bg-hover hover:text-fg"
            >
              <Plus className="size-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}
      <Reveal open={!collapsed}>
        {threads.map((thread, index) => {
          const family = (
            <ThreadFamily
              key={thread.id}
              thread={thread}
              activeThreadId={activeThreadId}
              last={thread === shown.at(-1)}
            />
          );
          return index < SHOWN ? (
            family
          ) : (
            <Reveal key={thread.id} open={shown.includes(thread)}>
              {family}
            </Reveal>
          );
        })}
        {(hidden > 0 || (showAll && threads.length > SHOWN)) && (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            className="mt-px h-row rounded-row pl-8 text-left text-xs text-fg-3 hover:bg-hover hover:text-fg"
          >
            {showAll ? "Show fewer" : `Show ${hidden} more`}
          </button>
        )}
        {threads.length === 0 && (
          <TreeRow lines={["last"]}>
            <button
              type="button"
              onClick={newThread}
              className="h-row w-full rounded-row px-2 text-left text-sm text-fg-3 hover:bg-hover hover:text-fg"
            >
              New thread
            </button>
          </TreeRow>
        )}
      </Reveal>
    </SidebarGroup>
  );
}
