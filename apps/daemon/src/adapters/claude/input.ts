import { readFile } from "node:fs/promises";
import type { TurnInput } from "../types.ts";

type Images = NonNullable<TurnInput["images"]>;

/** A message for Claude's stdin, as `--input-format stream-json` reads it. */
export async function claudeMessage(
  prompt: string,
  images: Images,
  read: (path: string) => Promise<Buffer> = readFile,
): Promise<object> {
  const blocks = await Promise.all(
    images.map(async ({ path, mime }) => ({
      type: "image",
      source: { type: "base64", media_type: mime, data: (await read(path)).toString("base64") },
    })),
  );
  const text = prompt ? [{ type: "text", text: prompt }] : [];
  const content = images.length === 0 ? prompt : [...blocks, ...text];
  return { type: "user", message: { role: "user", content } };
}
