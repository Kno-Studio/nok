import { ControlResponse } from "./stream-schema.ts";

/** Claude's control channel: requests go in on stdin, and answers come back in its stream. */
export function createClaudeControl(send: (message: object) => void) {
  const waiting = new Map<string, (ok: boolean) => void>();
  let count = 0;
  return {
    /** Resolves to whether Claude did it. */
    request(request: { subtype: string; [key: string]: unknown }): Promise<boolean> {
      const id = `nok-${++count}`;
      return new Promise((resolve) => {
        waiting.set(id, resolve);
        send({ type: "control_request", request_id: id, request });
      });
    },
    /** True when the message was an answer. */
    push(data: unknown): boolean {
      const answer = ControlResponse.safeParse(data);
      if (!answer.success) return false;
      const { request_id, subtype } = answer.data.response;
      waiting.get(request_id)?.(subtype === "success");
      waiting.delete(request_id);
      return true;
    },
    close() {
      for (const resolve of waiting.values()) resolve(false);
      waiting.clear();
    },
  };
}
