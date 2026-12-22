import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { FolderList } from "@nok/contracts";
import { rpcError } from "../rpc-error.ts";
import { expandPath } from "./git.ts";

const MAX_FOLDERS = 500;

/**
 * The folders inside one, for picking a project where there's no system picker. Names only:
 * looking inside each would make macOS ask for access to Documents, Desktop and so on.
 */
export async function listFolders(path?: string, home: string = homedir()): Promise<FolderList> {
  const abs = expandPath(path ?? home, home);
  const entries = await readdir(abs, { withFileTypes: true }).catch((err: { code?: string }) => {
    throw rpcError(
      "bad_request",
      err.code === "EACCES" || err.code === "EPERM"
        ? `Nok isn’t allowed to read ${abs}.`
        : `There’s no folder at ${abs}.`,
    );
  });
  const names = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));
  const parent = dirname(abs);
  return {
    path: abs,
    parent: parent === abs ? null : parent,
    folders: names.slice(0, MAX_FOLDERS).map((name) => ({ name, path: join(abs, name) })),
  };
}
