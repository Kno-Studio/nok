import { isAbsolute } from "node:path";
import { z } from "zod";

const AbsolutePath = z.string().min(1).refine(isAbsolute, "Path must be absolute.");

export const OpenInEditor = z.object({
  path: AbsolutePath,
  line: z.number().int().positive().optional(),
  editor: z.enum(["system", "vscode", "cursor", "zed"]).default("system"),
});

export const RevealPath = AbsolutePath;

export const Notice = z.object({
  title: z.string().min(1).max(200),
  body: z.string().max(500).optional(),
  threadId: z.string().min(1).max(200).optional(),
});

/** Only web and mail links leave the app; file: or custom schemes could run things. */
export const ExternalUrl = z
  .string()
  .url()
  .refine((u) => ["http:", "https:", "mailto:"].includes(new URL(u).protocol), "Unsupported link.");
