import { homedir } from "node:os";
import { join } from "node:path";
import { DATA_DIR_NAME } from "@nok/contracts";

/** Where Nok keeps its data. NOK_HOME moves all of it, for a copy that can't touch the real one. */
export function nokHome(home?: string): string {
  if (home) return join(home, DATA_DIR_NAME);
  return process.env.NOK_HOME || join(homedir(), DATA_DIR_NAME);
}

export function skillsDir(home?: string): string {
  return join(nokHome(home), "skills");
}

export function globalMemoryPath(home?: string): string {
  return join(nokHome(home), "memory", "GLOBAL.md");
}

export function profileMemoryPath(profileId: string, home?: string): string {
  return join(nokHome(home), "profiles", profileId, "MEMORY.md");
}
