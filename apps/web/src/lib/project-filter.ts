import type { ThreadState } from "@nok/client-runtime";
import type { Space } from "@nok/contracts";

export type FolderFilter = "any" | "single" | "multi";
export type ActivityFilter = "any" | "working" | "week" | "quiet" | "empty";
export type ProjectSort = "recent" | "name" | "threads";

export interface ProjectFilter {
  search: string;
  /** Null for every profile. */
  profileId: string | null;
  folders: FolderFilter;
  activity: ActivityFilter;
}

export const NO_FILTER: ProjectFilter = {
  search: "",
  profileId: null,
  folders: "any",
  activity: "any",
};

export interface Project {
  space: Space;
  /** Sub-threads aren't counted, as the sidebar shows them under their own. */
  threads: number;
  working: boolean;
  lastAt: number | null;
}

const WEEK = 7 * 24 * 60 * 60_000;

/** A project over several folders, which the agent works across. */
export const isMulti = (space: Space) => space.repos.length > 1;

export function toProjects(spaces: Space[], threads: ThreadState[]): Project[] {
  const bySpace = new Map<string, ThreadState[]>();
  for (const thread of threads) {
    if (!thread.spaceId) continue;
    const list = bySpace.get(thread.spaceId);
    if (list) list.push(thread);
    else bySpace.set(thread.spaceId, [thread]);
  }
  return spaces.map((space) => {
    const mine = bySpace.get(space.id) ?? [];
    return {
      space,
      threads: mine.filter((t) => !t.parent).length,
      working: mine.some((t) => t.status === "running" || t.status === "waiting"),
      lastAt: mine.reduce<number | null>(
        (last, t) => (t.statusAt ? Math.max(last ?? 0, t.statusAt) : last),
        null,
      ),
    };
  });
}

function matchesActivity(project: Project, activity: ActivityFilter, now: number): boolean {
  const recent = project.working || (project.lastAt !== null && now - project.lastAt < WEEK);
  switch (activity) {
    case "any":
      return true;
    case "working":
      return project.working;
    case "week":
      return recent;
    case "quiet":
      return project.threads > 0 && !recent;
    case "empty":
      return project.threads === 0;
  }
}

export function filterProjects(
  projects: Project[],
  { search, profileId, folders, activity }: ProjectFilter,
  now = Date.now(),
): Project[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return projects.filter((project) => {
    const { space } = project;
    if (profileId !== null && space.profileId !== profileId) return false;
    if (folders !== "any" && isMulti(space) !== (folders === "multi")) return false;
    if (!matchesActivity(project, activity, now)) return false;
    const text = [space.name, ...space.repos.flatMap((r) => [r.name, r.path, r.branch ?? ""])]
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export function sortProjects(projects: Project[], sort: ProjectSort): Project[] {
  const byName = (a: Project, b: Project) => a.space.name.localeCompare(b.space.name);
  return projects.toSorted((a, b) => {
    if (sort === "recent") return (b.lastAt ?? 0) - (a.lastAt ?? 0) || byName(a, b);
    if (sort === "threads") return b.threads - a.threads || byName(a, b);
    return byName(a, b);
  });
}
