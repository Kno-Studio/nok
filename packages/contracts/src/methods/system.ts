import { z } from "zod";
import { PROTOCOL_VERSION } from "../product.ts";

export const systemMethods = {
  ping: {
    params: z.object({}),
    result: z.object({ pong: z.literal(true), at: z.number() }),
  },
  hello: {
    params: z.object({ client: z.string().min(1) }),
    result: z.object({
      protocolVersion: z.literal(PROTOCOL_VERSION),
      daemonVersion: z.string(),
    }),
  },
} as const;
