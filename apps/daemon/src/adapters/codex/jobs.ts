import type { TurnInput } from "../types.ts";
import type { AppServer } from "./app-server.ts";
import { CommandOutput, Item, ItemNotification } from "./schema.ts";

/** Output of a command kept until we know whether it outlives the turn. */
const MAX_HELD = 256 * 1024;

interface Running {
  command: string;
  cwd: string;
  processId: string | null;
  held: string;
}

/** `/bin/zsh -lc 'pnpm dev'` → `pnpm dev`: Codex wraps every command in a shell. */
export function innerCommand(command: string): string {
  const inner = /^\S*sh -l?c (['"])([\s\S]*)\1$/.exec(command)?.[2];
  return inner ?? command;
}

/**
 * Follows the commands of one turn. Codex doesn't mark a command as background; the ones still
 * running when the turn ends are, and their output keeps arriving after it.
 */
export function trackCommands({
  server,
  threadId,
  cwd,
  startJob,
}: {
  server: AppServer;
  threadId: string;
  cwd: string;
  startJob: NonNullable<TurnInput["startJob"]>;
}) {
  const running = new Map<string, Running>();

  const stopListening = server.rpc.onNotification((method, params) => {
    if (method === "item/commandExecution/outputDelta") {
      const delta = CommandOutput.safeParse(params);
      if (!delta.success || delta.data.threadId !== threadId) return;
      const command = running.get(delta.data.itemId);
      if (command) command.held = (command.held + delta.data.delta).slice(-MAX_HELD);
      return;
    }
    const item = commandItem(method, params, threadId);
    if (!item) return;
    if (method === "item/completed") running.delete(item.id);
    else {
      running.set(item.id, {
        command: innerCommand(item.command),
        cwd: item.cwd ?? cwd,
        processId: item.processId ?? null,
        held: "",
      });
    }
  });

  // Nothing outlives the app-server.
  void server.exited.then(() => running.clear());

  return {
    /** Hands what's still running to the user as jobs. Call once, when the turn ends. */
    release() {
      stopListening();
      for (const [itemId, command] of running) follow(itemId, command);
      running.clear();
    },
  };

  function follow(itemId: string, { command, cwd: dir, processId, held }: Running) {
    // Experimental in Codex 0.179, so it isn't in the generated types.
    const stop = processId
      ? () => {
          server.rpc
            .request("thread/backgroundTerminals/terminate", { threadId, processId })
            .catch(() => {});
        }
      : undefined;
    const job = startJob({ command, cwd: dir, stop });
    if (held) job.output(held);
    const off = server.rpc.onNotification((method, params) => {
      if (method === "item/commandExecution/outputDelta") {
        const delta = CommandOutput.safeParse(params);
        if (delta.success && delta.data.itemId === itemId) job.output(delta.data.delta);
        return;
      }
      const item = commandItem(method, params, threadId);
      if (method !== "item/completed" || item?.id !== itemId) return;
      off();
      // Codex reports -1 for a command it ended itself.
      job.exit(item.exitCode === -1 ? null : (item.exitCode ?? null));
    });
    void server.exited.then(() => job.exit(null));
  }
}

function commandItem(method: string, params: unknown, threadId: string) {
  if (method !== "item/started" && method !== "item/completed") return undefined;
  const note = ItemNotification.safeParse(params);
  if (!note.success || note.data.threadId !== threadId) return undefined;
  const item = Item.safeParse(note.data.item);
  return item.success && item.data.type === "commandExecution" ? item.data : undefined;
}
