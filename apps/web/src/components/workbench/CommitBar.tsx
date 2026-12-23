import type { ThreadMode } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { toast } from "@nok/ui/components/sonner";
import { Textarea } from "@nok/ui/components/textarea";
import { GitBranch } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getSession } from "@/state/session";
import { confirmThen, DISCARD_COPY } from "@/state/ui";

interface CommitBarProps {
  mode: ThreadMode;
  branch: string | null;
  committable: number;
  busy: boolean;
  defaultMessage: string;
}

export function CommitBar({ mode, branch, committable, busy, defaultMessage }: CommitBarProps) {
  const session = getSession();
  const [writing, setWriting] = useState(false);
  const [message, setMessage] = useState(defaultMessage);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (writing) field.current?.select();
  }, [writing]);

  const submit = () => {
    if (!message.trim() || saving) return;
    setSaving(true);
    setError(null);
    session.commit(message.trim()).then(
      (commits) => {
        setWriting(false);
        setSaving(false);
        toast(`Committed ${commits.map((c) => c.sha).join(", ")}`);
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
        <div className="flex flex-col gap-2">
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
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      )}
      <div className="flex items-center gap-2">
        <span className="inline-flex min-w-0 flex-1 items-center gap-1 text-xs text-fg-3">
          <GitBranch className="size-3.5 shrink-0" strokeWidth={1.75} />
          <span className="truncate font-mono">{branch ?? "detached HEAD"}</span>
        </span>
        {mode === "worktree" && !writing && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => confirmThen(DISCARD_COPY, session.discard)}
          >
            Discard
          </Button>
        )}
        {writing ? (
          <>
            <Button variant="ghost" onClick={() => setWriting(false)}>
              Cancel
            </Button>
            <Button disabled={!canCommit || !message.trim() || saving} onClick={submit}>
              Commit <span className="font-mono font-normal opacity-60">⌘↵</span>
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
    </div>
  );
}
