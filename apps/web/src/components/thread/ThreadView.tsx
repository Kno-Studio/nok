import type { ApprovalDecision } from "@nok/contracts";
import { CircleDot, Folder, ShieldCheck } from "lucide-react";
import type { ThreadState } from "@/lib/thread-store";
import { Composer } from "./Composer";
import { Notice } from "./Notice";
import { Transcript } from "./Transcript";

interface ThreadViewProps {
  thread: ThreadState;
  repoName: string | undefined;
  repoPath: string | undefined;
  notice: string | null;
  canSend: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  onAnswer: (approvalId: string, decision: ApprovalDecision) => void;
}

/** A thread in progress: transcript above, reply composer and its settings below. */
export function ThreadView({
  thread,
  repoName,
  repoPath,
  notice,
  canSend,
  onSend,
  onStop,
  onAnswer,
}: ThreadViewProps) {
  return (
    <div className="flex h-full flex-col">
      <Transcript
        items={thread.items}
        repoName={repoName}
        repoPath={repoPath}
        onAnswer={onAnswer}
      />
      <div className="flex justify-center px-10 pt-3 pb-5.5">
        <div className="flex w-full max-w-155 flex-col gap-3">
          {notice && <Notice tone="danger">{notice}</Notice>}
          <div>
            <Composer
              variant="reply"
              label="Reply"
              placeholder="Reply, or steer the agent"
              running={thread.status === "running" || thread.status === "waiting"}
              onStop={onStop}
              onSubmit={canSend ? onSend : undefined}
            />
            <div className="flex items-center gap-4 px-1.5 pt-2 text-note text-fg-muted">
              <span className="inline-flex items-center gap-1.5">
                <CircleDot aria-hidden="true" className="size-3.25" strokeWidth={1.75} />
                Claude
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck aria-hidden="true" className="size-3.25" strokeWidth={1.75} />
                Supervised
              </span>
              {repoName && (
                <span className="inline-flex items-center gap-1.5">
                  <Folder aria-hidden="true" className="size-3.25" strokeWidth={1.75} />
                  {repoName}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
