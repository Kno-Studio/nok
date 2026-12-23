import { z } from "zod";

/** What the agents accept as images, and the file extension each one is stored with. */
export const IMAGE_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
} as const;
export const ImageMime = z.enum(
  Object.keys(IMAGE_TYPES) as [keyof typeof IMAGE_TYPES, ...(keyof typeof IMAGE_TYPES)[]],
);
export type ImageMime = z.infer<typeof ImageMime>;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES = 8;

/** The stored file's name: random hex and an extension, so it can never name a path. */
export const AttachmentId = z.string().regex(/^[a-f0-9]{32}\.(png|jpg|gif|webp)$/);
export type AttachmentId = z.infer<typeof AttachmentId>;

export const Images = z.array(AttachmentId).max(MAX_IMAGES);
