import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openDb } from "../../src/db/open.ts";
import { listFolders } from "../../src/spaces/folders.ts";
import { initRepo, inspectFolder } from "../../src/spaces/git.ts";
import { labelRepos } from "../../src/spaces/labels.ts";
import { createSpaceStore } from "../../src/spaces/store.ts";

/** A real git repo on branch `main`, optionally with a subfolder. */
function gitRepo(name: string): string {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "nok-space-"))), name);
  mkdirSync(join(root, "src"), { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
  return root;
}

const plainFolder = () => realpathSync(mkdtempSync(join(tmpdir(), "nok-plain-")));

describe("inspectFolder", () => {
  it("finds the repo's top folder, name and branch from a subfolder", async () => {
    const root = gitRepo("shop-api");
    expect(await inspectFolder(join(root, "src"))).toEqual({
      path: root,
      name: "shop-api",
      branch: "main",
      git: true,
    });
  });

  it("takes a folder without git as it is, and can set git up in it", async () => {
    const plain = plainFolder();
    expect(await inspectFolder(plain)).toMatchObject({ path: plain, branch: null, git: false });
    await initRepo(plain);
    expect(existsSync(join(plain, ".git"))).toBe(true);
    expect(await inspectFolder(plain)).toMatchObject({ path: plain, git: true });
  });

  it("refuses a missing path, the home folder and anything that holds it", async () => {
    const home = plainFolder();
    mkdirSync(join(home, "shop"));
    await expect(inspectFolder("/definitely/not/here")).rejects.toThrow(/no folder/);
    await expect(inspectFolder("~", home)).rejects.toThrow(/too broad/);
    await expect(inspectFolder("/", home)).rejects.toThrow(/too broad/);
    expect(await inspectFolder("~/shop", home)).toMatchObject({ name: "shop" });
  });
});

describe("listFolders", () => {
  it("lists folders by name, without files or hidden ones", async () => {
    const home = plainFolder();
    for (const name of ["web", "api", ".cache"]) mkdirSync(join(home, name));
    writeFileSync(join(home, "notes.txt"), "");
    const list = await listFolders(undefined, home);
    expect(list.path).toBe(home);
    expect(list.folders).toEqual([
      { name: "api", path: join(home, "api") },
      { name: "web", path: join(home, "web") },
    ]);
    expect((await listFolders("~/api", home)).parent).toBe(home);
    expect((await listFolders("/", home)).parent).toBeNull();
    await expect(listFolders("~/gone", home)).rejects.toThrow(/no folder/);
  });
});

describe("space store", () => {
  it("opens a folder as a project once per profile", async () => {
    const api = gitRepo("shop-api");
    const store = createSpaceStore(openDb(":memory:"));
    const first = await store.open(api);
    expect(first).toMatchObject({ space: { name: "shop-api" }, wholeRepo: false });
    const again = await store.open(join(api, "src"));
    expect(again).toMatchObject({ space: { id: first.space.id }, wholeRepo: true });
    const work = await store.open(api, "pr_work");
    expect(work.space.id).not.toBe(first.space.id);
  });

  it("opens a project beside a space that has the same folder with others", async () => {
    const api = gitRepo("api");
    const web = gitRepo("web");
    const store = createSpaceStore(openDb(":memory:"));
    const shop = await store.create("Storefront", [api, web]);
    const { space } = await store.open(api);
    expect(space.id).not.toBe(shop.id);
    store.remove(space.id);
    expect((await store.open(api)).space.id).not.toBe(space.id);
  });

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
    expect(store.checksChanges(id)).toBe(false);
    expect((await store.update(id, { checkChanges: true })).checkChanges).toBe(true);
    expect((await store.update(id, { name: "Shop" })).checkChanges).toBe(true);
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
