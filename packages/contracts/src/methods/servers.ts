import { z } from "zod";
import { SpaceId, ThreadId } from "../common.ts";

/** A web server running from one of the repos here. */
export const DevServer = z.object({
  url: z.url(),
  port: z.number().int(),
  repo: z.string(),
  /** What its first page is called. */
  title: z.string().nullable(),
  /** For a thread with worktrees: it runs from the user's own copy instead. */
  elsewhere: z.boolean(),
});
export type DevServer = z.infer<typeof DevServer>;

export const serverMethods = {
  "servers.list": {
    params: z.object({ spaceId: SpaceId, threadId: ThreadId.nullable() }),
    result: z.object({ servers: z.array(DevServer) }),
  },
} as const;
