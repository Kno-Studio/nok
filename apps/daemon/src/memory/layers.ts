import { globalMemoryPath, profileMemoryPath } from "../paths.ts";
import { readGlobalMemory } from "./global.ts";

/** GLOBAL.md, then the profile's MEMORY.md; each capped on its own. */
export function readLayeredMemory({
  profileId,
  home,
  warn,
}: {
  profileId?: string;
  home?: string;
  warn?: (message: string) => void;
}): string | undefined {
  const global = readGlobalMemory({ path: globalMemoryPath(home), warn });
  const profile = profileId
    ? readGlobalMemory({ path: profileMemoryPath(profileId, home), warn })
    : undefined;
  const parts = [global, profile].filter((p): p is string => Boolean(p?.trim()));
  return parts.length > 0 ? parts.join("\n\n") : undefined;
}
