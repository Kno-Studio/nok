import { cp, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import * as tar from "tar";
import { nokHome } from "../paths.ts";
import { DAEMON_VERSION } from "../version.ts";
import { DB_FILE, FOLDERS, MANIFEST, type Manifest } from "./manifest.ts";
import { copyDatabase } from "./sqlite.ts";

export interface ExportOptions {
  home?: string;
  dbPath?: string;
  now?: () => number;
}

const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

/** Writes Nok's data to a .tar.gz. Safe while the daemon runs. */
export async function exportData(
  file: string,
  { home, dbPath = join(nokHome(home), DB_FILE), now = Date.now }: ExportOptions = {},
): Promise<Manifest> {
  if (!(await exists(dbPath))) throw new Error(`There's no Nok data at ${dbPath}.`);
  if (await exists(file)) throw new Error(`${file} already exists. Choose another name.`);
  if (!(await exists(dirname(file)))) throw new Error(`There's no folder ${dirname(file)}.`);

  const staging = await mkdtemp(join(tmpdir(), "nok-export-"));
  const partial = `${file}.partial`;
  try {
    const manifest: Manifest = {
      app: "nok",
      format: 1,
      createdAt: now(),
      daemonVersion: DAEMON_VERSION,
      ...(await copyDatabase(dbPath, join(staging, DB_FILE))),
    };
    await writeFile(join(staging, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
    const entries = [MANIFEST, DB_FILE];
    for (const folder of FOLDERS) {
      const from = join(nokHome(home), folder);
      if (!(await exists(from))) continue;
      await cp(from, join(staging, folder), { recursive: true });
      entries.push(folder);
    }
    // It holds whole conversations, so only the user may read it.
    await writeFile(partial, "", { mode: 0o600 });
    await tar.create({ gzip: true, file: partial, cwd: staging, portable: true }, entries);
    await rename(partial, file);
    return manifest;
  } finally {
    await rm(staging, { recursive: true, force: true });
    await rm(partial, { force: true });
  }
}
