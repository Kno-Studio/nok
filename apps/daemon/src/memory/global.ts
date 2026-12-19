import { readFileSync } from "node:fs";
import { globalMemoryPath } from "../paths.ts";

/** GLOBAL.md is a short rule list; anything past this is cut. */
export const GLOBAL_MEMORY_MAX_BYTES = 8 * 1024;

export interface GlobalMemoryOptions {
  path?: string;
  maxBytes?: number;
  warn?: (message: string) => void;
}

/** Cuts to at most `maxBytes` of UTF-8 without splitting a character. */
function cutUtf8(text: string, maxBytes: number): string {
  const bytes = Buffer.from(text, "utf8");
  if (bytes.length <= maxBytes) return text;
  let end = maxBytes;
  // Step back past continuation bytes (10xxxxxx) to the start of a character.
  while (end > 0 && ((bytes[end] ?? 0) & 0xc0) === 0x80) end--;
  return bytes.subarray(0, end).toString("utf8");
}

/**
 * The text of `~/.nok/memory/GLOBAL.md`, capped, or undefined when the file is missing or empty.
 * Never creates the file.
 */
export function readGlobalMemory({
  path = globalMemoryPath(),
  maxBytes = GLOBAL_MEMORY_MAX_BYTES,
  warn = console.warn,
}: GlobalMemoryOptions = {}): string | undefined {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
  const cut = cutUtf8(text, maxBytes);
  if (cut.length < text.length) {
    warn(`${path} is over ${maxBytes} bytes; only the first ${maxBytes} are used.`);
  }
  return cut.trim() ? cut : undefined;
}
