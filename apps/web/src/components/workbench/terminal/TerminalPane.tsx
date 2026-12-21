import type { Space, TerminalInfo } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { EmptyState } from "@nok/ui/components/empty-state";
import { cn } from "cn";
import { Activity, Plus, SquareTerminal, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { getSession, useNok } from "@/state/session";
import { JobBar } from "./JobBar";
import { XtermView } from "./XtermView";

const COLS = 100;
const ROWS = 30;

interface TerminalPaneProps {
  space: Space;
  threadId: string | null;
}

/** Shells and background jobs of the open thread (or the space, with no thread), a tab each. */
export function TerminalPane({ space, threadId }: TerminalPaneProps) {
  const session = getSession();
  const connected = useNok((s) => s.status === "connected");
  const [terminals, setTerminals] = useState<TerminalInfo[] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const opened = useRef(false);

  const mine = useCallback(
    (t: TerminalInfo) => t.spaceId === space.id && t.threadId === threadId,
    [space.id, threadId],
  );

  const open = useCallback(() => {
    setError(null);
    session.request("terminal.open", { spaceId: space.id, threadId, cols: COLS, rows: ROWS }).then(
      (t) => {
        setTerminals((list) => [...(list ?? []), t]);
        setActive(t.terminalId);
      },
      (e: Error) => setError(e.message),
    );
  }, [session, space.id, threadId]);

  useEffect(() => {
    if (!connected) return;
    opened.current = false;
    session.request("terminal.list", {}).then(
      ({ terminals: all }) => {
        const list = all.filter(mine);
        setTerminals(list);
        setActive(list.at(-1)?.terminalId ?? null);
      },
      (e: Error) => setError(e.message),
    );
  }, [connected, session, mine]);

  // The first visit opens a shell, so the tab is never an empty screen with a button.
  useEffect(() => {
    if (terminals && terminals.length === 0 && !opened.current) {
      opened.current = true;
      open();
    }
  }, [terminals, open]);

  useEffect(
    () =>
      session.onTerminal((msg) => {
        if (msg.kind === "terminal_opened") {
          // Joins the tabs without taking over the one in use.
          if (mine(msg.terminal)) {
            setTerminals((list) => [...(list ?? []), msg.terminal]);
            setActive((id) => id ?? msg.terminalId);
          }
          return;
        }
        if (msg.kind !== "terminal_exit") return;
        setTerminals(
          (list) =>
            list?.map((t) =>
              t.terminalId === msg.terminalId ? { ...t, exited: true, exitCode: msg.exitCode } : t,
            ) ?? null,
        );
      }),
    [session, mine],
  );

  const close = (terminalId: string) => {
    session.request("terminal.close", { terminalId }).catch(() => {});
    setTerminals((list) => {
      const next = list?.filter((t) => t.terminalId !== terminalId) ?? [];
      if (active === terminalId) setActive(next.at(-1)?.terminalId ?? null);
      return next;
    });
  };

  const current = terminals?.find((t) => t.terminalId === active);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        role="tablist"
        aria-label="Terminals"
        className="flex h-row shrink-0 items-center gap-1 px-3"
      >
        {terminals?.map((t, i) => (
          <div
            key={t.terminalId}
            className={cn(
              "group flex h-6 items-center gap-1 rounded-control pr-1 pl-2 text-xs",
              t.terminalId === active ? "bg-selected text-fg" : "text-fg-3 hover:bg-hover",
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={t.terminalId === active}
              onClick={() => setActive(t.terminalId)}
              title={t.job ? t.title : undefined}
              className={cn(
                "flex max-w-40 items-center gap-1 font-mono",
                t.exited && "line-through",
              )}
            >
              {t.job && <Activity aria-hidden="true" className="size-3 shrink-0" strokeWidth={2} />}
              <span className="truncate">
                {t.title}
                {!t.job && terminals.length > 1 && ` ${i + 1}`}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Close ${t.title}`}
              onClick={() => close(t.terminalId)}
              className="rounded-control p-px text-fg-3 opacity-0 group-hover:opacity-100 hover:text-fg focus-visible:opacity-100"
            >
              <X className="size-3" strokeWidth={2} />
            </button>
          </div>
        ))}
        <Button variant="ghost" size="icon-sm" aria-label="New terminal" onClick={open}>
          <Plus className="size-3.5" strokeWidth={1.75} />
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        {error ? (
          <EmptyState title="Couldn’t start a shell">{error}</EmptyState>
        ) : current ? (
          <div className="flex h-full min-h-0 flex-col">
            {current.job && <JobBar terminal={current} />}
            <div className="min-h-0 flex-1">
              <XtermView
                key={current.terminalId}
                terminalId={current.terminalId}
                exited={current.exited}
                readOnly={current.job !== null}
              />
            </div>
          </div>
        ) : terminals && terminals.length === 0 ? (
          <EmptyState title="No terminal">
            <Button variant="ghost" onClick={open}>
              <SquareTerminal className="size-3.5" strokeWidth={1.75} />
              New terminal
            </Button>
          </EmptyState>
        ) : null}
      </div>
    </div>
  );
}
