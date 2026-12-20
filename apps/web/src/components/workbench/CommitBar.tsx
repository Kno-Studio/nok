import type { ThreadMode } from "@nok/contracts";
import { GitBranch } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";

interface CommitBarProps {
  mode: ThreadMode;
  branch: string | null;
  /** Files the commit would include. */
  committable: number;
  /** The thread is mid-turn: commit and discard wait. */
  busy: boolean;
  defaultMessage: string;
  onCommit: (message: string) => Promise<unknown>;
  onDiscard: () => void;
}

/** The workbench footer: branch, then Commit (and Discard for worktrees). */
export function CommitBar({
  mode,
  branch,
  committable,
  busy,
  defaultMessage,
  onCommit,
  onDiscard,
}: CommitBarProps) {
  const [writing, setWriting] = useState(false);
  const [message, setMessage] = useState(defaultMessage);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (writing) field.current?.select();
  }, [writing]);

  const submit = () => {
    if (!message.trim() || saving) return;
    setSaving(true);
    setError(null);
    onCommit(message.trim()).then(
      () => {
        setWriting(false);
        setSaving(false);
      },
      (err: Error) => {
        setError(err.message);
        setSaving(false);
      },
    );
  };

  const canCommit = committable > 0 && !busy;
  return (
    <div className="flex flex-col gap-2 px-3 pt-2 pb-3">
      {writing && (
        <div className="flex flex-col gap-1.5">
          <Textarea
            ref={field}
            aria-label="Commit message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submit();
              } else if (e.key === "Escape") {
                setWriting(false);
              }
            }}
          />
          {error && <p className="text-note text-danger">{error}</p>}
        </div>
      )}
      <div className="flex items-center gap-2">
        <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-xs text-fg-muted">
          <GitBranch className="size-3.25 shrink-0" strokeWidth={1.75} />
          <span className="truncate font-mono">{branch ?? "detached HEAD"}</span>
        </span>
        {mode === "worktree" && !writing && (
          <Button variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>
            Discard
          </Button>
        )}
        {writing ? (
          <>
            <Button variant="ghost" onClick={() => setWriting(false)}>
              Cancel
            </Button>
            <Button disabled={!canCommit || !message.trim() || saving} onClick={submit}>
              Commit <Kbd className="ml-0.5 bg-on-ink/15 text-on-ink">⌘↵</Kbd>
            </Button>
          </>
        ) : (
          <Button
            disabled={!canCommit}
            onClick={() => {
              setMessage(defaultMessage);
              setError(null);
              setWriting(true);
            }}
          >
            Commit{committable > 0 ? ` ${committable} file${committable === 1 ? "" : "s"}` : ""}
          </Button>
        )}
      </div>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogTitle>Discard this thread’s changes?</AlertDialogTitle>
          <AlertDialogDescription>
            Uncommitted changes in the thread’s worktree are thrown away. Commits stay, and your own
            checkout isn’t touched.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirming(false);
                onDiscard();
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
