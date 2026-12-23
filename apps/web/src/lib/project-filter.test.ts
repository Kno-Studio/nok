import type { ThreadState } from "@nok/client-runtime";
import type { Space } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { filterProjects, NO_FILTER, sortProjects, toProjects } from "./project-filter";

const NOW = 1_700_000_000_000;
const DAY = 24 * 60 * 60_000;
const repo = (name: string) => ({
  name,
  path: `/dev/${name}`,
  branch: "main",
  git: true,
  trusted: true,
});
const space = (id: string, profileId: string, repos: string[]) =>
  ({ id, name: id, profileId, repos: repos.map(repo) }) as Space;
const thread = (spaceId: string, over: Partial<ThreadState> = {}) =>
  ({ id: crypto.randomUUID(), spaceId, status: "idle", statusAt: NOW, ...over }) as ThreadState;

const projects = toProjects(
  [
    space("storefront", "work", ["shop-api", "shop-web"]),
    space("notes", "home", ["notes"]),
    space("empty", "home", ["empty"]),
  ],
  [
    thread("storefront", { status: "running", statusAt: NOW - 30 * DAY }),
    thread("storefront", { parent: { id: "x" } as ThreadState["parent"] }),
    thread("notes", { statusAt: NOW - 30 * DAY }),
  ],
);
const ids = (patch: Partial<typeof NO_FILTER>) =>
  filterProjects(projects, { ...NO_FILTER, ...patch }, NOW).map((p) => p.space.id);

describe("project filters", () => {
  it("counts threads without their sub-threads", () => {
    expect(projects.map((p) => p.threads)).toEqual([1, 1, 0]);
  });

  it("filters by profile and by how many folders", () => {
    expect(ids({ profileId: "home" })).toEqual(["notes", "empty"]);
    expect(ids({ folders: "multi" })).toEqual(["storefront"]);
    expect(ids({ folders: "single", profileId: "work" })).toEqual([]);
  });

  it("filters by activity", () => {
    expect(ids({ activity: "working" })).toEqual(["storefront"]);
    expect(ids({ activity: "quiet" })).toEqual(["notes"]);
    expect(ids({ activity: "empty" })).toEqual(["empty"]);
  });

  it("searches names and folders", () => {
    expect(ids({ search: "SHOP web" })).toEqual(["storefront"]);
    expect(ids({ search: "nothing" })).toEqual([]);
  });

  it("sorts", () => {
    expect(sortProjects(projects, "name").map((p) => p.space.id)).toEqual([
      "empty",
      "notes",
      "storefront",
    ]);
    expect(sortProjects(projects, "recent")[0]?.space.id).toBe("storefront");
  });
});
