import { readFile } from "node:fs/promises";
import type { TurnInput } from "../types.ts";

type Images = NonNullable<TurnInput["images"]>;

/**
 * What goes on Claude's stdin. Plain text needs nothing more; images go as content blocks in
 * one stream-json user message, which `--input-format stream-json` reads.
 */
export async function claudeStdin(
  prompt: string,
  images: Images,
  read: (path: string) => Promise<Buffer> = readFile,
): Promise<string> {
  if (images.length === 0) return prompt;
  const blocks = await Promise.all(
    images.map(async ({ path, mime }) => ({
      type: "image",
      source: { type: "base64", media_type: mime, data: (await read(path)).toString("base64") },
    })),
  );
  const content = prompt ? [...blocks, { type: "text", text: prompt }] : blocks;
  return `${JSON.stringify({ type: "user", message: { role: "user", content } })}\n`;
}
