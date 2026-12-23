import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { repoMap } from "../../src/mcp/repo-map.ts";
import { search } from "../../src/mcp/search.ts";
import { listRepoFiles } from "../../src/spaces/files.ts";
import { sh } from "../helpers/git-repo.ts";

let dir: string;

beforeEach(async () => {
  dir = await realpath(await mkdtemp(join(tmpdir(), "nok-list-")));
  // What a Python virtualenv leaves in the folder it is made in.
  await write(".gitignore", "*\n");
});

afterEach(() => rm(dir, { recursive: true, force: true }));

async function write(path: string, text = "hello\n") {
  await mkdir(dirname(join(dir, path)), { recursive: true });
  await writeFile(join(dir, path), text);
}

const list = async (path: string) =>
  (await listRepoFiles([{ name: "it", path: join(dir, path) }])).files.map((f) => f.path);

describe("listing files", () => {
  it("ignores what a repo ignores, but not what the folder around it does", async () => {
    await write("repo/.gitignore", "dist\n");
    await write("repo/src/a.ts");
    await write("repo/dist/a.js");
    sh(join(dir, "repo"), "init", "-q");
    expect(await list("repo")).toEqual([".gitignore", "src/a.ts"]);

    const repos = [{ name: "it", path: join(dir, "repo") }];
    expect(JSON.stringify(await search(repos, { query: "hello" }))).toContain("src/a.ts");
    expect(JSON.stringify(await repoMap(repos, {}))).toContain("(1 files)");
  });

  it("keeps a repo's ignores for a project in one of its folders", async () => {
    await write("repo/.gitignore", "dist\n");
    await write("repo/app/a.ts");
    await write("repo/app/dist/a.js");
    sh(join(dir, "repo"), "init", "-q");
    expect(await list("repo/app")).toEqual(["a.ts"]);
  });

  it("does the same for a folder without git", async () => {
    await write("plain/.gitignore", "node_modules\n");
    await write("plain/a.ts");
    await write("plain/node_modules/x.js");
    expect(await list("plain")).toEqual([".gitignore", "a.ts"]);
  });

  it("says so when a folder can't be read, instead of showing nothing", async () => {
    await expect(list("gone")).rejects.toThrow();
  });
});
