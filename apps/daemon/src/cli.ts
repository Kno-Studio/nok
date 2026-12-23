import { resolve } from "node:path";
import { exportData } from "./transfer/export.ts";
import { importData } from "./transfer/import.ts";
import type { Manifest } from "./transfer/manifest.ts";

export const USAGE = `Usage:
  nok                 Start the daemon
  nok export <file>   Save threads, spaces, profiles, memory and skills to a .tar.gz
  nok import <file>   Replace them with an export's (the current ones are backed up)`;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const summary = ({ counts }: Manifest) =>
  [
    plural(counts.threads, "thread"),
    plural(counts.spaces, "space"),
    plural(counts.profiles, "profile"),
  ].join(", ");

export interface CliDeps {
  /** The folder relative paths start from. */
  cwd: string;
  home?: string;
  dbPath?: string;
  print: (line: string) => void;
  startDaemon: () => Promise<unknown>;
}

/** Runs one command and returns the exit code; undefined while the daemon keeps running. */
export async function runCli(args: string[], deps: CliDeps): Promise<number | undefined> {
  const [command, file, ...extra] = args;
  if (command === undefined) {
    await deps.startDaemon();
    return undefined;
  }
  if (command === "help" || command === "--help" || command === "-h") {
    deps.print(USAGE);
    return 0;
  }
  if ((command !== "export" && command !== "import") || !file || extra.length > 0) {
    deps.print(USAGE);
    return 2;
  }
  const path = resolve(deps.cwd, file);
  try {
    if (command === "export") {
      const manifest = await exportData(path, { home: deps.home, dbPath: deps.dbPath });
      deps.print(`Saved ${summary(manifest)} to ${path}`);
      deps.print("It holds your full conversations, so keep it private.");
      return 0;
    }
    const { manifest, backup } = await importData(path, { home: deps.home });
    deps.print(`Imported ${summary(manifest)}.`);
    if (backup) deps.print(`Your previous data is in ${backup}`);
    deps.print("Repos start untrusted here; trust them again in Settings > Permissions.");
    return 0;
  } catch (err) {
    deps.print(err instanceof Error ? err.message : String(err));
    return 1;
  }
}
