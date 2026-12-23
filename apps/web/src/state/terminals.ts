import type { TerminalInfo } from "@nok/contracts";
import { toast } from "@nok/ui/components/sonner";
import { useEffect } from "react";
import { createStore, useStore } from "@/lib/store";
import { getSession, useNok } from "./session";

export interface TerminalsState {
  /** Every shell and background job the daemon has, in all threads; null until it answers. */
  all: TerminalInfo[] | null;
}

export const terminals = createStore<TerminalsState>({ all: null });

export const useTerminals = () => useStore(terminals, (s) => s.all);

const update = (change: (all: TerminalInfo[]) => TerminalInfo[]) =>
  terminals.set((s) => ({ all: change(s.all ?? []) }));

export const addTerminalInfo = (info: TerminalInfo) =>
  update((all) => [...all.filter((t) => t.terminalId !== info.terminalId), info]);

export const removeTerminalInfo = (terminalId: string) =>
  update((all) => all.filter((t) => t.terminalId !== terminalId));

/** Keeps the list in step with the daemon. Mounted once. */
export function useTerminalFeed() {
  const connected = useNok((s) => s.status === "connected");
  useEffect(() => {
    if (!connected) return;
    getSession()
      .request("terminal.list", {})
      .then(
        ({ terminals: all }) => terminals.set({ all }),
        () => {},
      );
  }, [connected]);
  useEffect(
    () =>
      getSession().onTerminal((msg) => {
        if (msg.kind === "terminal_opened") addTerminalInfo(msg.terminal);
        if (msg.kind !== "terminal_exit") return;
        const { terminalId, exitCode } = msg;
        update((all) =>
          all.map((t) => (t.terminalId === terminalId ? { ...t, exited: true, exitCode } : t)),
        );
      }),
    [],
  );
}

export const stopJob = (terminalId: string) =>
  getSession()
    .request("terminal.stop", { terminalId })
    .catch((err: Error) => toast(err.message));
