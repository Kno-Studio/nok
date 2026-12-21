import { existsSync } from "node:fs";
import Database from "better-sqlite3";
import type { Manifest } from "./manifest.ts";

const count = (db: Database.Database, sql: string) =>
  (db.prepare(sql).get() as { n: number } | undefined)?.n ?? 0;

/** Copies a database, even one in use, and describes the copy. */
export async function copyDatabase(from: string, to: string) {
  const db = new Database(from, { fileMustExist: true });
  try {
    await db.backup(to);
  } finally {
    db.close();
  }
  return describeDatabase(to);
}

export function describeDatabase(path: string): Pick<Manifest, "migrations" | "counts"> {
  const db = new Database(path, { fileMustExist: true });
  try {
    return {
      migrations: count(db, "SELECT count(*) AS n FROM __drizzle_migrations"),
      counts: {
        profiles: count(db, "SELECT count(*) AS n FROM profiles"),
        spaces: count(db, "SELECT count(*) AS n FROM spaces WHERE removed_at IS NULL"),
        threads: count(db, "SELECT count(*) AS n FROM threads"),
      },
    };
  } finally {
    db.close();
  }
}

/**
 * Does a daemon have this database open? Only a lone connection may leave WAL mode, so
 * trying to is a check that needs no lock file and can't go stale after a crash.
 */
export function isInUse(path: string): boolean {
  if (!existsSync(path)) return false;
  const db = new Database(path, { timeout: 0 });
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("journal_mode = DELETE");
    return false;
  } catch (err) {
    if ((err as { code?: string }).code?.startsWith("SQLITE_BUSY")) return true;
    throw err;
  } finally {
    db.close();
  }
}
