import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import * as tar from "tar";
import { afterEach, describe, expect, it } from "vitest";
import { runCli, USAGE } from "../../src/cli.ts";
import { lockData } from "../../src/db/lock.ts";
import { type Db, openDb } from "../../src/db/open.ts";
import { threads, trustedRepos } from "../../src/db/schema.ts";
import { exportData } from "../../src/transfer/export.ts";
import { importData } from "../../src/transfer/import.ts";
import { tempDir } from "../helpers/git-repo.ts";

const open: Db[] = [];
afterEach(() => {
  for (const db of open.splice(0)) db.$client.close();
});

function put(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/** A home with one thread named `id`; its database stays open, like a running daemon's. */
function home(id: string) {
  const dir = tempDir();
  const nok = join(dir, ".nok");
  const db = openDb(join(nok, "nok.db"));
  open.push(db);
  db.insert(threads).values({ id, createdAt: 1 }).run();
  db.insert(trustedRepos).values({ path: "/dev/shop-api", trustedAt: 1 }).run();
  put(join(nok, "memory", "GLOBAL.md"), `memory of ${id}`);
  return { dir, nok, db, stop: () => open.splice(open.indexOf(db), 1)[0]?.$client.close() };
}

function read(nok: string) {
  const db = openDb(join(nok, "nok.db"));
  open.push(db);
  return {
    threads: db
      .select()
      .from(threads)
      .all()
      .map((t) => t.id),
    trusted: db.select().from(trustedRepos).all(),
  };
}

const names = async (file: string) => {
  const list: string[] = [];
  await tar.list({ file, onReadEntry: (e) => list.push(e.path) });
  return list;
};

async function archive(files: Record<string, string>) {
  const dir = tempDir();
  for (const [name, text] of Object.entries(files)) put(join(dir, name), text);
  const file = join(tempDir(), "x.tar.gz");
  await tar.create({ gzip: true, file, cwd: dir }, Object.keys(files));
  return file;
}

describe("export", () => {
  it("saves a running Nok's data, and nothing that isn't on the list", async () => {
    const from = home("th_1");
    put(join(from.nok, "run", "mcp-x.json"), "secret token");
    put(join(from.nok, "logs", "daemon.log"), "log");
    put(join(from.nok, "worktrees", "th_1", "a.ts"), "code");
    put(join(from.nok, "skills", "release", "SKILL.md"), "x");
    const file = join(tempDir(), "nok.tar.gz");
    const manifest = await exportData(file, { home: from.dir, now: () => 5 });

    expect(manifest).toMatchObject({
      format: 1,
      createdAt: 5,
      counts: { threads: 1, profiles: 1 },
    });
    const listed = await names(file);
    expect(listed).toContain("nok.db");
    expect(listed).toContain("skills/release/SKILL.md");
    expect(listed.filter((n) => /run|logs|worktrees/.test(n))).toEqual([]);
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it("never overwrites a file, and says when there's nothing to export", async () => {
    const from = home("th_1");
    const file = join(tempDir(), "nok.tar.gz");
    writeFileSync(file, "mine");
    await expect(exportData(file, { home: from.dir })).rejects.toThrow(/already exists/);
    expect(readFileSync(file, "utf8")).toBe("mine");
    await expect(exportData(`${file}2`, { home: tempDir() })).rejects.toThrow(/no Nok data/);
  });
});

describe("import", () => {
  async function exported(id = "th_new") {
    const from = home(id);
    const file = join(tempDir(), "nok.tar.gz");
    await exportData(file, { home: from.dir });
    return file;
  }

  it("replaces the data, backs up the old, and leaves worktrees and logs alone", async () => {
    const file = await exported();
    const to = home("th_old");
    put(join(to.nok, "worktrees", "th_old", "a.ts"), "code");
    to.stop();
    const { backup } = await importData(file, { home: to.dir });

    expect(read(to.nok)).toEqual({ threads: ["th_new"], trusted: [] });
    expect(readFileSync(join(to.nok, "memory", "GLOBAL.md"), "utf8")).toBe("memory of th_new");
    expect(existsSync(join(to.nok, "worktrees", "th_old", "a.ts"))).toBe(true);
    expect(read(backup as string).threads).toEqual(["th_old"]);
    expect(readdirSync(to.nok).filter((n) => n.startsWith(".import-"))).toEqual([]);
  });

  it("works on a machine with no Nok data", async () => {
    const file = await exported();
    const dir = tempDir();
    expect((await importData(file, { home: dir })).backup).toBeNull();
    expect(read(join(dir, ".nok")).threads).toEqual(["th_new"]);
  });

  it("refuses while a daemon holds the lock, and an export still works", async () => {
    const file = await exported();
    const to = home("th_old");
    to.stop();
    const lock = lockData(join(to.nok, "nok.db"));
    await expect(importData(file, { home: to.dir })).rejects.toThrow(/already running/);
    const saved = await exportData(join(tempDir(), "x.tar.gz"), { home: to.dir });
    expect(saved.counts.threads).toBe(1);
    lock.release();
    await importData(file, { home: to.dir });
    expect(read(to.nok).threads).toEqual(["th_new"]);
  });

  it("lets Nok start once it's done, or has failed", async () => {
    const to = home("th_old");
    to.stop();
    const path = join(to.nok, "nok.db");
    await expect(
      importData(await archive({ "readme.md": "hi" }), { home: to.dir }),
    ).rejects.toThrow(/isn't a Nok export/);
    lockData(path, { waitMs: 0 }).release();
    await importData(await exported(), { home: to.dir });
    lockData(path, { waitMs: 0 }).release();
  });

  it("refuses while a daemon has the database open", async () => {
    const file = await exported();
    const to = home("th_old");
    await expect(importData(file, { home: to.dir })).rejects.toThrow(/Nok is running/);
    expect(read(to.nok).threads).toEqual(["th_old"]);
  });

  it("refuses other archives and newer exports before touching anything", async () => {
    const to = home("th_old");
    to.stop();
    const manifest = { app: "nok", format: 2 };
    const cases: [Record<string, string>, RegExp][] = [
      [{ "readme.md": "hi" }, /isn't a Nok export/],
      [{ "manifest.json": "{" }, /isn't a Nok export/],
      [{ "manifest.json": JSON.stringify(manifest) }, /newer Nok/],
    ];
    for (const [files, error] of cases) {
      await expect(importData(await archive(files), { home: to.dir })).rejects.toThrow(error);
    }
    expect(read(to.nok).threads).toEqual(["th_old"]);
    expect(existsSync(join(to.nok, "backups"))).toBe(false);
  });

  it("refuses a database with migrations this build doesn't know", async () => {
    const from = home("th_new");
    from.db.$client.exec("INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('x', 9e15)");
    const file = join(tempDir(), "nok.tar.gz");
    await exportData(file, { home: from.dir });
    await expect(importData(file, { home: tempDir() })).rejects.toThrow(/newer Nok/);
  });
});

describe("nok command", () => {
  const run = async (args: string[], extra: object = {}) => {
    const lines: string[] = [];
    let started = 0;
    const code = await runCli(args, {
      cwd: "/",
      print: (line) => lines.push(line),
      startDaemon: async () => started++,
      ...extra,
    });
    return { code, lines, started };
  };

  it("starts the daemon with no arguments, and explains itself otherwise", async () => {
    expect(await run([])).toEqual({ code: undefined, lines: [], started: 1 });
    expect(await run(["--help"])).toEqual({ code: 0, lines: [USAGE], started: 0 });
    expect((await run(["export"])).code).toBe(2);
    expect((await run(["exprot", "a"])).code).toBe(2);
  });

  it("exports to a path relative to where it was typed, and fails with a plain message", async () => {
    const from = home("th_1");
    const cwd = tempDir();
    const ok = await run(["export", "a.tar.gz"], { cwd, home: from.dir });
    expect(ok.code).toBe(0);
    expect(ok.lines[0]).toBe(`Saved 1 thread, 0 spaces, 1 profile to ${join(cwd, "a.tar.gz")}`);
    const again = await run(["export", "a.tar.gz"], { cwd, home: from.dir });
    expect(again).toMatchObject({ code: 1, lines: [expect.stringMatching(/already exists/)] });
  });
});
