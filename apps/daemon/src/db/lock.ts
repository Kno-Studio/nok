import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";

export interface DataLock {
  release(): void;
}

/** Long enough for a daemon that's just closing, as on a quick restart. */
const WAIT_MS = 2_000;

/**
 * Keeps a second daemon, or an import, away from a database while this process uses it. It's an
 * SQLite lock on an empty file beside the database: the system drops it when the process ends,
 * even in a crash, so there's never a stale one to clean up.
 */
export function lockData(
  dbPath: string,
  { nativeBinding, waitMs = WAIT_MS }: { nativeBinding?: string; waitMs?: number } = {},
): DataLock {
  const dir = dirname(dbPath);
  mkdirSync(dir, { recursive: true });
  const file = new Database(`${dbPath}.lock`, { nativeBinding, timeout: waitMs });
  try {
    file.exec("BEGIN EXCLUSIVE");
  } catch (err) {
    file.close();
    if (!(err as { code?: string }).code?.startsWith("SQLITE_BUSY")) throw err;
    throw new Error(`Nok is already running with the data in ${dir}. Quit it, then retry.`);
  }
  return { release: () => void file.close() };
}
