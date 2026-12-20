import { open, stat } from "node:fs/promises";
import { extname } from "node:path";
import type { FileContent } from "@nok/contracts";
import { rpcError } from "../rpc-error.ts";

const TEXT_LIMIT = 1024 * 1024;
const IMAGE_LIMIT = 10 * 1024 * 1024;
const SNIFF = 8000;

const IMAGES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

async function head(path: string, bytes: number): Promise<Buffer> {
  const file = await open(path, "r");
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await file.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

/** Reads a confined path for the viewer: text (capped), an image, or just its size. */
export async function readFile(path: string): Promise<FileContent> {
  const info = await stat(path);
  if (!info.isFile()) throw rpcError("bad_request", "That’s a folder, not a file.");
  const size = info.size;
  const mime = IMAGES[extname(path).toLowerCase()];
  if (mime) {
    if (size > IMAGE_LIMIT) return { kind: "too_large", size };
    return { kind: "image", mime, base64: (await head(path, size)).toString("base64"), size };
  }
  const buf = await head(path, Math.min(size, TEXT_LIMIT));
  if (buf.subarray(0, SNIFF).includes(0)) return { kind: "binary", size };
  return { kind: "text", text: buf.toString("utf8"), truncated: size > TEXT_LIMIT, size };
}
