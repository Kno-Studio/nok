import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { type BetterSQLite3Database, drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { nokHome } from "../paths.ts";
import * as schema from "./schema.ts";

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

// Computed on use: inside a bundle import.meta.url is the bundle, and callers pass a path.
const migrationsDir = () => join(dirname(fileURLToPath(import.meta.url)), "../../drizzle");

/** How many migrations this build knows. */
export function migrationCount(dir = migrationsDir()): number {
  const journal = JSON.parse(readFileSync(join(dir, "meta", "_journal.json"), "utf8"));
  return journal.entries.length;
}

export function defaultDbPath(env: NodeJS.ProcessEnv = process.env): string {
  return env.NOK_DB ?? join(nokHome(), "nok.db");
}

export interface OpenDbOptions {
  /** better-sqlite3's compiled addon, when it isn't the one in node_modules (Electron). */
  nativeBinding?: string;
  migrationsDir?: string;
}

export function openDb(path: string = defaultDbPath(), options: OpenDbOptions = {}): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path, { nativeBinding: options.nativeBinding });
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  // Overwrites deleted rows, so an erased conversation can't be read back from the file.
  sqlite.pragma("secure_delete = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: options.migrationsDir ?? migrationsDir() });
  return db;
}
