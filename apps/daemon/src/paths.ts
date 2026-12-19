import { homedir } from "node:os";
import { join } from "node:path";
import { DATA_DIR_NAME } from "@nok/contracts";

/** Root of the user's Nok data (memory, skills, SQLite). Not created here. */
export function nokHome(home: string = homedir()): string {
  return join(home, DATA_DIR_NAME);
}

export function globalMemoryPath(home?: string): string {
  return join(nokHome(home), "memory", "GLOBAL.md");
}
