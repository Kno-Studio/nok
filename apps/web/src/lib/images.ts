import { IMAGE_TYPES, type ImageMime, MAX_IMAGE_BYTES } from "@nok/contracts";

export const IMAGE_ACCEPT = Object.keys(IMAGE_TYPES).join(",");

const isImageMime = (type: string): type is ImageMime => type in IMAGE_TYPES;

/** Why a file can't be sent as an image, or null when it can. */
export function imageProblem(file: { type: string; size: number; name: string }): string | null {
  if (!isImageMime(file.type)) return `${file.name || "That file"} isn’t a PNG, JPEG, GIF or WebP.`;
  if (file.size > MAX_IMAGE_BYTES) return `${file.name || "That image"} is over 5 MB.`;
  return null;
}

export async function toBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export const asMime = (type: string): ImageMime => (isImageMime(type) ? type : "image/png");

/** Image files among pasted or dropped items. */
export const imageFiles = (files: FileList | null | undefined): File[] =>
  [...(files ?? [])].filter((f) => f.type.startsWith("image/"));
