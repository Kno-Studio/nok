import type { ServerMessage } from "@nok/contracts";

export type Send = (msg: ServerMessage) => void;

/** Fans daemon pushes (events, thread status) out to every connected client. */
export function createHub() {
  const clients = new Set<Send>();
  return {
    add(send: Send) {
      clients.add(send);
      return () => clients.delete(send);
    },
    broadcast(msg: ServerMessage) {
      for (const send of clients) send(msg);
    },
  };
}

export type Hub = ReturnType<typeof createHub>;
