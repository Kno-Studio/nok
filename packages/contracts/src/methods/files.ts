import { z } from "zod";
import { AttachmentId, ImageMime, MAX_IMAGE_BYTES } from "../attachments.ts";
import { Ok, SpaceId, ThreadId } from "../common.ts";

/** A file in one of the space's repos, or in the thread's worktree of it. */
const FileRef = {
  spaceId: SpaceId,
  threadId: ThreadId.nullable(),
  repo: z.string().min(1),
  path: z.string().min(1).max(4096),
};

export const FileContent = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string(), truncated: z.boolean(), size: z.number() }),
  z.object({ kind: z.literal("image"), mime: z.string(), base64: z.string(), size: z.number() }),
  z.object({ kind: z.literal("binary"), size: z.number() }),
  z.object({ kind: z.literal("too_large"), size: z.number() }),
]);
export type FileContent = z.infer<typeof FileContent>;

export const EditorId = z.enum(["vscode", "cursor", "zed"]);
export type EditorId = z.infer<typeof EditorId>;

export const fileMethods = {
  "repo.read": {
    params: z.object(FileRef),
    result: FileContent,
  },
  /** Editors found on PATH, in a stable order. */
  "editors.list": {
    params: z.object({}),
    result: z.object({ editors: z.array(EditorId) }),
  },
  /** Keeps an image under ~/.nok/attachments so a message can carry it. */
  "attachment.add": {
    params: z.object({
      mime: ImageMime,
      base64: z.string().max(Math.ceil(MAX_IMAGE_BYTES / 3) * 4),
    }),
    result: z.object({ id: AttachmentId }),
  },
  "attachment.read": {
    params: z.object({ id: AttachmentId }),
    result: z.object({ mime: ImageMime, base64: z.string() }),
  },
  "editor.open": {
    params: z.object({ ...FileRef, editor: EditorId, line: z.number().int().min(1).optional() }),
    result: Ok,
  },
} as const;
