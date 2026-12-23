import { describe, expect, it } from "vitest";
import { openDb } from "../../src/db/open.ts";
import { profiles as profilesTable } from "../../src/db/schema.ts";
import { createProfileStore } from "../../src/profiles/store.ts";
import { createSpaceStore } from "../../src/spaces/store.ts";

function setup() {
  const db = openDb(":memory:");
  let n = 0;
  const repo = (path: string) => ({
    path,
    name: path.split("/").pop() ?? path,
    branch: "main",
    git: true,
  });
  const profiles = createProfileStore(db, { home: "/home/nok", newId: () => `${++n}` });
  const spaces = createSpaceStore(db, {
    newId: () => `${++n}`,
    inspect: async (p) => repo(p),
    describe: async (p) => repo(p),
  });
  return { profiles, spaces };
}

describe("profiles", () => {
  it("starts with Personal, which holds spaces by default", async () => {
    const { profiles, spaces } = setup();
    expect(profiles.list()).toEqual([
      {
        id: "pr_personal",
        name: "Personal",
        git: null,
        agent: "claude",
        memoryPath: "/home/nok/.nok/profiles/pr_personal/MEMORY.md",
      },
    ]);
    const space = await spaces.create("Storefront", ["/r/shop-api"]);
    expect(space.profileId).toBe("pr_personal");
  });

  it("puts Personal back when it's missing, and leaves an existing one alone", () => {
    const db = openDb(":memory:");
    db.delete(profilesTable).run();
    const store = createProfileStore(db);
    expect(store.list().map((p) => p.id)).toEqual(["pr_personal"]);
    store.update("pr_personal", { name: "Me" });
    expect(
      createProfileStore(db)
        .list()
        .map((p) => p.name),
    ).toEqual(["Me"]);
  });

  it("creates, updates and moves spaces between profiles", async () => {
    const { profiles, spaces } = setup();
    const work = profiles.create({
      name: "Work",
      git: { name: "Sam Shop", email: "sam@example.com" },
      agent: "codex",
    });
    expect(work).toMatchObject({ id: "pr_1", agent: "codex", git: { name: "Sam Shop" } });
    expect(profiles.update(work.id, { git: null, name: "Day job" })).toMatchObject({
      name: "Day job",
      git: null,
      agent: "codex",
    });
    const space = await spaces.create("Storefront", ["/r/shop-api"], work.id);
    expect(spaces.profileOf(space.id)).toBe(work.id);
    await spaces.update(space.id, { profileId: "pr_personal" });
    expect(spaces.profileOf(space.id)).toBe("pr_personal");
  });

  it("won't remove Personal or a profile that still has spaces", async () => {
    const { profiles, spaces } = setup();
    expect(() => profiles.remove("pr_personal")).toThrow(/Personal/);
    const work = profiles.create({ name: "Work", git: null, agent: "claude" });
    const space = await spaces.create("Storefront", ["/r/shop-api"], work.id);
    expect(() => profiles.remove(work.id)).toThrow(/Move this profile's spaces/);
    spaces.remove(space.id);
    profiles.remove(work.id);
    expect(profiles.exists(work.id)).toBe(false);
  });
});

describe("trusted repos", () => {
  it("marks repos trusted, and a space trusted only when all its repos are", async () => {
    const { spaces } = setup();
    const space = await spaces.create("Storefront", ["/r/shop-api", "/r/shop-web"]);
    expect(spaces.isTrusted(space.id)).toBe(false);
    spaces.trust("/r/shop-api", true);
    expect((await spaces.get(space.id)).repos.map((r) => r.trusted)).toEqual([true, false]);
    expect(spaces.isTrusted(space.id)).toBe(false);
    spaces.trust("/r/shop-web", true);
    spaces.trust("/r/shop-web", true);
    expect(spaces.isTrusted(space.id)).toBe(true);
    spaces.trust("/r/shop-api", false);
    expect(spaces.isRepoTrusted("/r/shop-api")).toBe(false);
    expect(spaces.isKnownRepo("/r/shop-web")).toBe(true);
    expect(spaces.isKnownRepo("/r/elsewhere")).toBe(false);
  });
});
