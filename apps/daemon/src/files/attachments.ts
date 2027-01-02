import { randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AttachmentId, IMAGE_TYPES, type ImageMime, MAX_IMAGE_BYTES } from "@nok/contracts";
import { nokHome } from "../paths.ts";
import { rpcError } from "../rpc-error.ts";

export interface StoredImage {
  path: string;
  mime: ImageMime;
}

const MIME_OF = Object.fromEntries(
  Object.entries(IMAGE_TYPES).map(([mime, ext]) => [ext, mime as ImageMime]),
);

/** The first bytes of each format, so a renamed file can't pass as an image. */
function looksLike(mime: ImageMime, bytes: Buffer): boolean {
  const ascii = (from: number, to: number) => bytes.subarray(from, to).toString("latin1");
  switch (mime) {
    case "image/png":
      return bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    case "image/jpeg":
      return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    case "image/gif":
      return ascii(0, 4) === "GIF8";
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
  }
}

/** Images sent with messages, kept as files named by random ids. */
export function createAttachments(dir = join(nokHome(), "attachments")) {
  const locate = (id: string): StoredImage => {
    const parsed = AttachmentId.safeParse(id);
    const mime = parsed.success ? MIME_OF[id.split(".")[1] ?? ""] : undefined;
    if (!mime) throw rpcError("bad_request", "That isn't an image Nok stored.");
    return { path: join(dir, id), mime };
  };

  return {
    locate,
    async add(mime: ImageMime, base64: string): Promise<string> {
      const bytes = Buffer.from(base64, "base64");
      if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) {
        throw rpcError("bad_request", "Images can be up to 5 MB.");
      }
      if (!looksLike(mime, bytes)) throw rpcError("bad_request", "That file isn't a valid image.");
      const id = `${randomBytes(16).toString("hex")}.${IMAGE_TYPES[mime]}`;
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFile(join(dir, id), bytes, { mode: 0o600, flag: "wx" });
      return id;
    },
    async read(id: string): Promise<{ mime: ImageMime; base64: string }> {
      const { path, mime } = locate(id);
      try {
        return { mime, base64: (await readFile(path)).toString("base64") };
      } catch {
        throw rpcError("not_found", "That image is gone.");
      }
    },
    remove(ids: string[]): void {
      for (const id of ids) rmSync(locate(id).path, { force: true });
    },
  };
}

export type Attachments = ReturnType<typeof createAttachments>;
