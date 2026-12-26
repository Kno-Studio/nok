import { Button } from "@nok/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@nok/ui/components/dialog";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { XtermView } from "@/components/workbench/terminal/XtermView";
import { closeCommandRun, runCommand, useCommandRun } from "@/state/command-run";

/** The terminal a suggested command runs in. */
export function CommandRunDialog() {
  const run = useCommandRun();
  const failed = run?.exited && run.exitCode !== 0;
  return (
    <Dialog
      open={run !== null}
      // A stray click or an Escape meant for the command shouldn't stop it.
      onOpenChange={(open, { reason }) => {
        if (!open && (run?.exited || reason === "close-press")) closeCommandRun();
      }}
    >
      {run && (
        <DialogContent className="w-[min(720px,calc(100vw-48px))]" initialFocus={false}>
          <div className="flex flex-col gap-1 pr-8">
            <DialogTitle>{run.title}</DialogTitle>
            <DialogDescription className="font-mono text-xs break-all">
              {run.command}
            </DialogDescription>
          </div>
          {run.error ? (
            <NoticeRow tone="danger">{run.error}</NoticeRow>
          ) : (
            <div className="-mx-2 h-80">
              {run.terminalId && (
                <XtermView terminalId={run.terminalId} exited={run.exited} autoFocus />
              )}
            </div>
          )}
          <div className="flex items-center gap-2">
            <span role="status" className="flex-1 text-sm text-fg-3">
              {!run.exited ? "Running…" : failed ? "It didn’t finish." : "Finished."}
            </span>
            {failed && (
              <Button
                variant="soft"
                onClick={() => void runCommand(run.title, run.command, run.onDone)}
              >
                Run again
              </Button>
            )}
            <Button variant={run.exited ? "default" : "ghost"} onClick={closeCommandRun}>
              {!run.exited ? "Cancel" : failed ? "Close" : "Done"}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
