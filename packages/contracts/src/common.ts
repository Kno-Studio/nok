import { z } from "zod";

export const Ok = z.object({ ok: z.literal(true) });
export const ThreadId = z.string().min(1);
export const SpaceId = z.string().min(1);
export const Prompt = z.string().trim().min(1).max(100_000);
export const Seq = z.number().int().nonnegative();
