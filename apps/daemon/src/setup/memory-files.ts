import { open } from "node:fs/promises";
import { basename, join } from "node:path";
import type { MemoryFile } from "@nok/contracts";

const FILES = ["CLAUDE.md", "AGENTS.md"] as const;
const PREVIEW_BYTES = 2_000;

async function readStart(path: string): Promise<string | undefined> {
  const handle = await open(path, "r").catch(() => undefined);
  if (!handle) return undefined;
  try {
    const buf = Buffer.alloc(PREVIEW_BYTES);
    const { bytesRead } = await handle.read(buf, 0, PREVIEW_BYTES, 0);
    return new TextDecoder().decode(buf.subarray(0, bytesRead)).trim();
  } catch {
    return undefined;
  } finally {
    await handle.close();
  }
}

/** The CLAUDE.md and AGENTS.md at each repo's root, with the first lines of each. */
export async function findMemoryFiles(repoPaths: string[]): Promise<MemoryFile[]> {
  const found = await Promise.all(
    [...new Set(repoPaths)].flatMap((repo) =>
      FILES.map(async (file) => {
        const path = join(repo, file);
        const preview = await readStart(path);
        return preview ? [{ repo: basename(repo), path, file, preview }] : [];
      }),
    ),
  );
  return found.flat();
}
