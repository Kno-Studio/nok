/** JSON-RPC 2.0 over JSONL, as agents speak it on stdio. */
type Id = string | number;

export type NotificationListener = (method: string, params: unknown) => void;
export type RequestHandler = (method: string, params: unknown) => Promise<unknown>;

export type RpcFailure = Error & { code: number; data?: unknown };

export const rpcFailure = (message: string, code: number, data?: unknown): RpcFailure =>
  Object.assign(new Error(message), { code, data });

const codeOf = (err: unknown) =>
  typeof (err as RpcFailure)?.code === "number" ? (err as RpcFailure).code : -32603;

interface Pending {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

export interface RpcConnection {
  request: <T = unknown>(method: string, params: unknown) => Promise<T>;
  notify: (method: string, params?: unknown) => void;
  onNotification: (listener: NotificationListener) => () => void;
  /** Answers requests the server sends; a throw becomes a JSON-RPC error. */
  setRequestHandler: (handler: RequestHandler) => void;
  /** Feeds one line from the server. */
  receive: (line: string) => void;
  /** Rejects every pending request; later requests fail at once. */
  close: (err: Error) => void;
}

/** `envelope` goes on every message: ACP wants a "jsonrpc" field, `codex app-server` has none. */
export function createRpcConnection(
  write: (line: string) => void,
  envelope: { jsonrpc?: "2.0" } = {},
): RpcConnection {
  const pending = new Map<Id, Pending>();
  const listeners = new Set<NotificationListener>();
  let handler: RequestHandler = async (method) => {
    throw rpcFailure(`Nok doesn't handle ${method}.`, -32601);
  };
  let nextId = 1;
  let closed: Error | undefined;

  const send = (msg: object) => {
    if (!closed) write(`${JSON.stringify({ ...envelope, ...msg })}\n`);
  };

  const answer = (id: Id, method: string, params: unknown) => {
    handler(method, params).then(
      (result) => send({ id, result: result ?? {} }),
      (err: unknown) =>
        send({
          id,
          error: {
            code: codeOf(err),
            message: err instanceof Error ? err.message : String(err),
          },
        }),
    );
  };

  return {
    request<T>(method: string, params: unknown): Promise<T> {
      if (closed) return Promise.reject(closed);
      const id = nextId++;
      return new Promise<T>((resolve, reject) => {
        pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
        send({ id, method, params });
      });
    },
    notify(method, params) {
      send(params === undefined ? { method } : { method, params });
    },
    onNotification(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setRequestHandler(next) {
      handler = next;
    },
    receive(line) {
      let msg: { id?: Id; method?: string; params?: unknown; result?: unknown; error?: unknown };
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (typeof msg !== "object" || msg === null) return;
      if (msg.method !== undefined && msg.id !== undefined) {
        answer(msg.id, msg.method, msg.params);
      } else if (msg.method !== undefined) {
        for (const listener of listeners) listener(msg.method, msg.params);
      } else if (msg.id !== undefined) {
        const waiting = pending.get(msg.id);
        if (!waiting) return;
        pending.delete(msg.id);
        const error = msg.error as { message?: string; code?: number; data?: unknown } | undefined;
        if (error)
          waiting.reject(
            rpcFailure(
              error.message ?? "The agent reported an error.",
              error.code ?? 0,
              error.data,
            ),
          );
        else waiting.resolve(msg.result);
      }
    },
    close(err) {
      if (closed) return;
      closed = err;
      for (const waiting of pending.values()) waiting.reject(err);
      pending.clear();
      listeners.clear();
    },
  };
}
