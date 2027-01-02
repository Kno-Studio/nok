import { isAbsolute } from "node:path";
import { z } from "zod";

const AbsolutePath = z.string().min(1).refine(isAbsolute, "Path must be absolute.");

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

/** A tenth of a second is 3200 bytes. */
export const Sound = z.instanceof(ArrayBuffer).refine((b) => b.byteLength <= 65_536);

export const TabKey = z.string().min(1).max(200);

const Pixels = z.number().min(-100_000).max(100_000);
export const Area = z.object({ x: Pixels, y: Pixels, width: Pixels, height: Pixels });

export const BrowserMove = z.enum(["back", "forward", "reload", "stop", "inspect"]);

export const PointAt = z.enum(["element", "area"]);

export const WebAddress = z
  .url()
  .max(8000)
  .refine((u) => /^https?:$/.test(new URL(u).protocol), "Unsupported address.");
