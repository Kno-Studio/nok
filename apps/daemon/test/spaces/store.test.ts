import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "../../src/db/open.ts";
import { inspectRepo } from "../../src/spaces/git.ts";
import { labelRepos } from "../../src/spaces/labels.ts";
import { createSpaceStore } from "../../src/spaces/store.ts";

/** A real git repo on branch `main`, optionally with a subfolder. */
function gitRepo(name: string): string {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "nok-space-"))), name);
  mkdirSync(join(root, "src"), { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
  return root;
}

describe("inspectRepo", () => {
  it("finds the repo's top folder, name and branch from a subfolder", async () => {
    const root = gitRepo("shop-api");
    expect(await inspectRepo(join(root, "src"))).toEqual({
      path: root,
      name: "shop-api",
      branch: "main",
    });
  });

  it("refuses a folder that isn't a git repo, and a missing path", async () => {
    const plain = realpathSync(mkdtempSync(join(tmpdir(), "nok-plain-")));
    await expect(inspectRepo(plain)).rejects.toMatchObject({ code: "bad_request" });
    await expect(inspectRepo("/definitely/not/here")).rejects.toThrow(/no folder/);
  });
});

describe("space store", () => {
  it("creates a space with its repos in order, resolved to their top folders", async () => {
    const api = gitRepo("api");
    const web = gitRepo("web");
    const store = createSpaceStore(openDb(":memory:"));
    const space = await store.create(" Storefront ", [join(api, "src"), web, api]);
    expect(space.name).toBe("Storefront");
    expect(space.repos.map((r) => r.path)).toEqual([api, web]);
    expect(await store.list()).toEqual([space]);
  });

  it("refuses a space with a path that isn't a repo, and saves nothing", async () => {
    const store = createSpaceStore(openDb(":memory:"));
    await expect(store.create("X", ["/nope"])).rejects.toMatchObject({ code: "bad_request" });
    expect(await store.list()).toEqual([]);
    expect(store.isEmpty()).toBe(true);
  });

  it("renames, changes repos, and hides a removed space", async () => {
    const api = gitRepo("api");
    const web = gitRepo("web");
    const store = createSpaceStore(openDb(":memory:"));
    const { id } = await store.create("Shop", [api]);
    expect(
      (await store.update(id, { name: "Storefront", repoPaths: [web, api] })).repos,
    ).toMatchObject([{ name: "web" }, { name: "api" }]);
    store.remove(id);
    expect(await store.list()).toEqual([]);
    expect(() => store.repoPaths(id)).toThrow(/removed/);
    expect(store.isEmpty()).toBe(false);
  });
});

describe("labelRepos", () => {
  it("keeps folder names and numbers duplicates", () => {
    expect(labelRepos(["/a/api", "/b/api", "/c/web"]).map((r) => r.name)).toEqual([
      "api",
      "api-2",
      "web",
    ]);
  });
});
