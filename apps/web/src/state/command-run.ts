import { createStore, useStore } from "@/lib/store";
import { getSession } from "./session";

export interface CommandRun {
  title: string;
  command: string;
  /** Null until the daemon has started it. */
  terminalId: string | null;
  exited: boolean;
  exitCode: number | null;
  error: string | null;
  /** Looks again at whatever the command was meant to fix. */
  onDone: () => void;
}

const store = createStore<{ run: CommandRun | null }>({ run: null });
let stopListening = () => {};

export const useCommandRun = () => useStore(store, (s) => s.run);

const checkAgents = () => {
  getSession()
    .checkAgents()
    .catch(() => {});
};

const close = (terminalId: string) => {
  getSession()
    .request("terminal.close", { terminalId })
    .catch(() => {});
};

/** Runs a command Nok suggests, in a terminal over the app. One at a time. */
export async function runCommand(title: string, command: string, onDone = checkAgents) {
  closeCommandRun();
  const run: CommandRun = {
    title,
    command,
    terminalId: null,
    exited: false,
    exitCode: null,
    error: null,
    onDone,
  };
  store.set({ run });
  const patch = (change: Partial<CommandRun>) =>
    store.set((s) => (s.run ? { run: { ...s.run, ...change } } : {}));
  const session = getSession();
  try {
    const { terminalId } = await session.request("terminal.run", { command, cols: 80, rows: 20 });
    // Closed, or another one started, while the daemon was at it.
    if (store.get().run !== run) return close(terminalId);
    stopListening = session.onTerminal((msg) => {
      if (msg.kind !== "terminal_exit" || msg.terminalId !== terminalId) return;
      patch({ exited: true, exitCode: msg.exitCode });
      onDone();
    });
    patch({ terminalId });
  } catch (err) {
    if (store.get().run === run) patch({ error: (err as Error).message, exited: true });
  }
}

/** Stops the command if it's still going. */
export function closeCommandRun() {
  const { run } = store.get();
  if (!run) return;
  stopListening();
  stopListening = () => {};
  store.set({ run: null });
  if (run.terminalId) close(run.terminalId);
  if (!run.exited) run.onDone();
}
