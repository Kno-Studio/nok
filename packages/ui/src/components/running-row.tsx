import type { ReactNode } from "react";
import { Button } from "./button";
import { StatusMark } from "./status-mark";

/** A command that's running, with its output a click away and a way to stop it. */
function RunningRow({
  children,
  onOpen,
  onStop,
}: {
  children: ReactNode;
  onOpen: () => void;
  onStop?: () => void;
}) {
  return (
    <div data-slot="running-row" className="flex h-row items-center gap-2 pl-2">
      <button
        type="button"
        onClick={onOpen}
        className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-row text-left text-xs text-fg-3 outline-none hover:text-fg focus-visible:bg-hover"
      >
        <StatusMark kind="running" />
        <span className="min-w-0 truncate font-mono text-fg-2">{children}</span>
      </button>
      {onStop && (
        <Button variant="quiet" size="sm" onClick={onStop}>
          Stop
        </Button>
      )}
    </div>
  );
}

export { RunningRow };
