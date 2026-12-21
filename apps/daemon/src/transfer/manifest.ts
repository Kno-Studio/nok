import { z } from "zod";

export const MANIFEST = "manifest.json";
export const DB_FILE = "nok.db";

/**
 * What an export holds, besides the database. A list of what goes in, not what stays out:
 * ~/.nok/run has access tokens, and anything added there later must not leak by default.
 */
export const FOLDERS = ["attachments", "memory", "profiles", "skills"] as const;

export const Manifest = z.object({
  app: z.literal("nok"),
  format: z.literal(1),
  createdAt: z.number(),
  daemonVersion: z.string(),
  /** Migrations applied to the database, so an older Nok refuses a newer export. */
  migrations: z.number().int(),
  counts: z.object({ profiles: z.number(), spaces: z.number(), threads: z.number() }),
});
export type Manifest = z.infer<typeof Manifest>;
