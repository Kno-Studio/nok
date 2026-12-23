import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { confine } from "../../src/files/confine.ts";
import { editorArgs } from "../../src/files/editors.ts";
import { readFile } from "../../src/files/read.ts";
import { workRoots } from "../../src/files/roots.ts";

let dir: string;
let repo: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "nok-files-"));
  repo = join(dir, "shop-api");
  await mkdir(join(repo, "src"), { recursive: true });
  await writeFile(join(repo, "src/login.ts"), "export const limit = 5;\n");
  await writeFile(join(repo, "logo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  await writeFile(join(repo, "app.bin"), Buffer.from([1, 0, 2, 0]));
  await writeFile(join(dir, "secret.txt"), "outside\n");
  await symlink(join(dir, "secret.txt"), join(repo, "escape.txt"));
});

afterAll(() => rm(dir, { recursive: true, force: true }));

describe("confine", () => {
  it("resolves a path inside the repo", async () => {
    expect(await confine(repo, "src/login.ts")).toMatch(/shop-api\/src\/login\.ts$/);
  });

  it.each([
    ["a parent path", "../secret.txt"],
    ["an absolute path", "/etc/hosts"],
    ["a symlink that leaves the repo", "escape.txt"],
    ["the repo root itself", "."],
  ])("refuses %s", async (_, path) => {
    await expect(confine(repo, path)).rejects.toMatchObject({ code: "bad_request" });
  });

  it("reports a missing file as not found", async () => {
    await expect(confine(repo, "nope.ts")).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("readFile", () => {
  it("reads text", async () => {
    expect(await readFile(join(repo, "src/login.ts"))).toEqual({
      kind: "text",
      text: "export const limit = 5;\n",
      truncated: false,
      size: 24,
    });
  });

  it("returns images as base64 with their type", async () => {
    expect(await readFile(join(repo, "logo.png"))).toMatchObject({
      kind: "image",
      mime: "image/png",
      base64: "iVBORw==",
    });
  });

  it("doesn't send binary files", async () => {
    expect(await readFile(join(repo, "app.bin"))).toEqual({ kind: "binary", size: 4 });
  });
});

describe("workRoots", () => {
  const spaces = { repoPaths: () => ["/dev/shop-api", "/dev/shop-web"] };
  const workspace = (spaceId: string | null, repos: { name: string; path: string }[] = []) => ({
    workspace: () => ({ spaceId, repos }),
  });

  it("uses the space's repos without a thread", () => {
    expect(workRoots({ spaces, threads: workspace("s1") }, "s1", null).map((r) => r.name)).toEqual([
      "shop-api",
      "shop-web",
    ]);
  });

  it("uses the thread's worktrees once it has them", () => {
    const wt = [{ name: "shop-api", path: "/wt/shop-api" }];
    expect(workRoots({ spaces, threads: workspace("s1", wt) }, "s1", "t1")).toEqual(wt);
  });

  it("refuses a thread from another space", () => {
    expect(() => workRoots({ spaces, threads: workspace("s2") }, "s1", "t1")).toThrow(/space/);
  });
});

describe("editorArgs", () => {
  it("jumps to a line in each editor", () => {
    expect(editorArgs("vscode", "/r/a.ts", 3)).toEqual(["-g", "/r/a.ts:3"]);
    expect(editorArgs("cursor", "/r/a.ts")).toEqual(["-g", "/r/a.ts"]);
    expect(editorArgs("zed", "/r/a.ts", 3)).toEqual(["/r/a.ts:3"]);
  });
});
