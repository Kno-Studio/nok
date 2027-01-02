import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import * as tar from "tar";
import { lockData } from "../db/lock.ts";
import { migrationCount, openDb } from "../db/open.ts";
import { trustedRepos } from "../db/schema.ts";
import { nokHome } from "../paths.ts";
import { DB_FILE, FOLDERS, MANIFEST, Manifest } from "./manifest.ts";
import { describeDatabase, isInUse } from "./sqlite.ts";

export interface ImportOptions {
  home?: string;
  now?: () => number;
}

export interface ImportResult {
  manifest: Manifest;
  /** Where the replaced data went, or null when there was none. */
  backup: string | null;
}

const REPLACED = [DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`, ...FOLDERS];

async function readManifest(dir: string): Promise<Manifest> {
  const text = await readFile(join(dir, MANIFEST), "utf8").catch(() => undefined);
  if (text === undefined) throw new Error("That file isn't a Nok export.");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a Nok export.");
  }
  if (typeof (json as Manifest)?.format === "number" && (json as Manifest).format > 1) {
    throw new Error("That export is from a newer Nok. Update Nok, then retry.");
  }
  const parsed = Manifest.safeParse(json);
  if (!parsed.success) throw new Error("That file isn't a Nok export.");
  return parsed.data;
}

/** Migrates the imported database, and refuses one from a newer Nok. */
function prepareDatabase(path: string) {
  if (!existsSync(path)) throw new Error("That export has no database.");
  const before = describeDatabase(path).migrations;
  if (before > migrationCount()) {
    throw new Error("That export is from a newer Nok. Update Nok, then retry.");
  }
  const db = openDb(path);
  // Trust is about the folders on one machine, so it doesn't travel.
  db.delete(trustedRepos).run();
  db.$client.pragma("journal_mode = DELETE");
  db.$client.close();
}

/**
 * Replaces Nok's data with an export's. Everything is checked and migrated in a staging folder
 * first; then the current data moves to ~/.nok/backups. Worktrees and logs stay as they are.
 */
export async function importData(
  file: string,
  { home, now = Date.now }: ImportOptions = {},
): Promise<ImportResult> {
  const root = nokHome(home);
  if (!existsSync(file)) throw new Error(`There's no file ${file}.`);
  // Held to the end, so Nok can't start halfway through.
  const lock = lockData(join(root, DB_FILE));
  let staging: string | undefined;
  try {
    // A Nok from before the lock existed doesn't hold it.
    if (isInUse(join(root, DB_FILE))) {
      throw new Error("Nok is running. Quit the app and stop the daemon, then retry.");
    }
    // Inside ~/.nok, so the moves below are renames on one disk.
    staging = await mkdtemp(join(root, ".import-"));
    await tar.extract({
      file,
      cwd: staging,
      strict: true,
      filter: (_, entry) =>
        "type" in entry && (entry.type === "File" || entry.type === "Directory"),
    });
    const manifest = await readManifest(staging);
    prepareDatabase(join(staging, DB_FILE));
    return { manifest, backup: await swap(root, staging, now()) };
  } finally {
    if (staging) await rm(staging, { recursive: true, force: true });
    lock.release();
  }
}

/** Moves the current data to a backup and the staged data in; undoes both if a move fails. */
async function swap(root: string, staging: string, at: number): Promise<string | null> {
  const stamp = new Date(at).toISOString().replace(/[:.]/g, "-");
  const backup = join(root, "backups", `before-import-${stamp}`);
  const current = REPLACED.filter((name) => existsSync(join(root, name)));
  const incoming = REPLACED.filter((name) => existsSync(join(staging, name)));
  if (current.length > 0) await mkdir(backup, { recursive: true, mode: 0o700 });

  const undo: (() => Promise<void>)[] = [];
  const move = async (from: string, to: string) => {
    await rename(from, to);
    undo.unshift(() => rename(to, from));
  };
  try {
    for (const name of current) await move(join(root, name), join(backup, name));
    for (const name of incoming) await move(join(staging, name), join(root, name));
  } catch (err) {
    for (const step of undo) await step();
    throw err;
  }
  return current.length > 0 ? backup : null;
}
