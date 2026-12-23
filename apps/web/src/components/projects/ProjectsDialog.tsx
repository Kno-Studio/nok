import { Button } from "@nok/ui/components/button";
import { Checkbox } from "@nok/ui/components/checkbox";
import { Dialog, DialogContent, DialogTitle } from "@nok/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Input } from "@nok/ui/components/input";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { ChevronDown, FolderOpen, Folders, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Choice } from "@/components/workbench/Choice";
import {
  filterProjects,
  NO_FILTER,
  type ProjectFilter,
  type ProjectSort,
  sortProjects,
  toProjects,
} from "@/lib/project-filter";
import { openFolder } from "@/state/projects";
import { getSession, useNok } from "@/state/session";
import { confirmThen, showNewThread, ui, useUi } from "@/state/ui";
import { ProjectFilters } from "./ProjectFilters";
import { ProjectLine } from "./ProjectLine";

const SORTS: { id: ProjectSort; label: string }[] = [
  { id: "recent", label: "Recent first" },
  { id: "name", label: "By name" },
  { id: "threads", label: "Most threads" },
];

const close = () => ui.set({ projectsOpen: false });

/**
 * Every project of every profile, to find, open, move and remove. It steps aside for the dialogs
 * it opens, and is back as it was after them.
 */
export function ProjectsDialog() {
  const open = useUi((s) => s.projectsOpen);
  const aside = useUi((s) => s.spaceDialog.open || s.removingSpace !== null || s.confirm !== null);
  const spaces = useNok((s) => s.spaces);
  const threads = useNok((s) => s.threads);
  const profiles = useNok((s) => s.profiles) ?? [];
  const [filter, setFilter] = useState<ProjectFilter>(NO_FILTER);
  const [sort, setSort] = useState<ProjectSort>("recent");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const session = getSession();

  const projects = useMemo(
    () =>
      open && spaces
        ? toProjects(
            spaces,
            threads.order.flatMap((id) => threads.byId[id] ?? []),
          )
        : [],
    [open, spaces, threads],
  );
  const shown = sortProjects(filterProjects(projects, filter), sort);
  // Only what's in view, so nothing hidden by a filter is moved or removed.
  const selected = shown.filter(({ space }) => picked.has(space.id)).map(({ space }) => space);
  const change = (patch: Partial<ProjectFilter>) => setFilter({ ...filter, ...patch });
  const filtered = Object.keys(NO_FILTER).some(
    (key) => filter[key as keyof ProjectFilter] !== NO_FILTER[key as keyof ProjectFilter],
  );

  const pick = (ids: string[], on: boolean) => {
    const next = new Set(picked);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setPicked(next);
  };
  const move = (ids: string[], profileId: string) => {
    session.run(Promise.all(ids.map((spaceId) => session.updateSpace({ spaceId, profileId }))));
    setPicked(new Set());
  };
  const removeSelected = () => {
    const ids = selected.map((space) => space.id);
    confirmThen(
      {
        title: ids.length === 1 ? `Remove ${selected[0]?.name}?` : `Remove ${ids.length} projects?`,
        description: "They leave the sidebar with their threads. Your files stay as they are.",
        action: "Remove",
      },
      () => {
        for (const id of ids) session.removeSpace(id);
        setPicked(new Set());
      },
    );
  };

  return (
    <Dialog open={open && !aside} onOpenChange={(projectsOpen) => ui.set({ projectsOpen })}>
      <DialogContent className="h-[min(680px,calc(100vh-96px))] w-[min(920px,calc(100vw-48px))] flex-row gap-0 overflow-hidden p-0">
        <nav
          aria-label="Filters"
          className="flex w-52 shrink-0 flex-col gap-4 overflow-y-auto bg-canvas p-3"
        >
          <DialogTitle className="px-2 pt-1 text-sm">Projects</DialogTitle>
          <ProjectFilters
            projects={projects}
            profiles={profiles}
            filter={filter}
            onChange={change}
          />
        </nav>
        <div className="flex min-w-0 flex-1 flex-col gap-3 pt-4">
          <div className="flex items-center gap-2 pr-12 pl-4">
            <Input
              aria-label="Search projects"
              placeholder="Search by name, folder or branch"
              value={filter.search}
              onChange={(e) => change({ search: e.target.value })}
            />
            <Choice label="Sort" options={SORTS} value={sort} onChange={setSort} />
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button />}>
                <Plus className="size-3.5" strokeWidth={2} /> Add
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto">
                <DropdownMenuItem
                  onClick={() => {
                    close();
                    void openFolder();
                  }}
                >
                  <FolderOpen /> Open a folder
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => ui.set({ spaceDialog: { open: true } })}>
                  <Folders /> Combine several folders
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="flex h-control shrink-0 items-center gap-3 px-6 text-xs text-fg-3">
            <Checkbox
              aria-label="Select all"
              disabled={shown.length === 0}
              checked={shown.length > 0 && selected.length === shown.length}
              onCheckedChange={(on) =>
                pick(
                  shown.map(({ space }) => space.id),
                  on,
                )
              }
            />
            {selected.length > 0 ? (
              <>
                <span>{selected.length} selected</span>
                {profiles.length > 1 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" />}>
                      Move to profile
                      <ChevronDown className="size-3 text-fg-4" strokeWidth={2} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-auto">
                      {profiles.map((p) => (
                        <DropdownMenuItem
                          key={p.id}
                          onClick={() =>
                            move(
                              selected.filter((s) => s.profileId !== p.id).map((s) => s.id),
                              p.id,
                            )
                          }
                        >
                          {p.name}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <Button variant="ghost" onClick={removeSelected}>
                  Remove
                </Button>
              </>
            ) : (
              <span>
                {shown.length === 1 ? "1 project" : `${shown.length} projects`}
                {filtered && ` of ${projects.length}`}
              </span>
            )}
            {filtered && (
              <Button variant="quiet" className="ml-auto" onClick={() => setFilter(NO_FILTER)}>
                Clear filters
              </Button>
            )}
          </div>
          {spaces === null ? (
            <Loading label="Loading projects" className="px-4">
              <SkeletonRows rows={6} icon />
            </Loading>
          ) : shown.length === 0 ? (
            <EmptyState title={projects.length === 0 ? "No projects yet" : "Nothing matches"}>
              {projects.length === 0
                ? "Open a folder to start one."
                : "Try another search, or clear the filters."}
            </EmptyState>
          ) : (
            <ul
              aria-label="Projects"
              className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto px-4 pb-4"
            >
              {shown.map((project) => {
                const { space } = project;
                return (
                  <ProjectLine
                    key={space.id}
                    project={project}
                    profiles={profiles}
                    selected={picked.has(space.id)}
                    onSelect={(on) => pick([space.id], on)}
                    onOpen={() => {
                      close();
                      session.selectSpace(space.id);
                      showNewThread();
                    }}
                    onEdit={() => ui.set({ spaceDialog: { open: true, space } })}
                    onMove={(profileId) => move([space.id], profileId)}
                    onRemove={() => ui.set({ removingSpace: space })}
                  />
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
