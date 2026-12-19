import type { ApprovalDecision } from "@nok/contracts";
import type { ThreadState } from "@/lib/thread-store";
import { Composer } from "./Composer";
import { ComposerOptions } from "./ComposerOptions";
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
        <div className="flex w-full max-w-3xl flex-col">
          {notice && (
            <div className="mb-3">
              <Notice tone="danger">{notice}</Notice>
            </div>
          )}
          <Composer
            variant="reply"
            label="Reply"
            placeholder="Reply, or steer the agent"
            running={thread.status === "running" || thread.status === "waiting"}
            onStop={onStop}
            onSubmit={canSend ? onSend : undefined}
          />
          <ComposerOptions repoLabel={repoName} agentLabel="Claude" modeLabel="Supervised" />
        </div>
      </div>
    </div>
  );
}
