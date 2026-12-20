import type { ApprovalDecision, RepoFile } from "@nok/contracts";
import type { ReactNode } from "react";
import type { ThreadState } from "@/lib/thread-store";
import type { RepoScope } from "@/lib/tool-summary";
import { Composer } from "./Composer";
import { ComposerOptions } from "./ComposerOptions";
import { Notice } from "./Notice";
import { Transcript } from "./Transcript";
import { WorktreeToggle } from "./WorktreeToggle";

interface ThreadViewProps {
  thread: ThreadState;
  repos: RepoScope;
  repoChip?: ReactNode;
  agentChip?: ReactNode;
  notice: string | null;
  canSend: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  onAnswer: (approvalId: string, decision: ApprovalDecision) => void;
  limitNotice?: ReactNode;
  files?: () => Promise<RepoFile[]>;
  multiRepo?: boolean;
}

export function ThreadView({
  thread,
  repos,
  repoChip,
  agentChip,
  notice,
  canSend,
  onSend,
  onStop,
  onAnswer,
  limitNotice,
  files,
  multiRepo,
}: ThreadViewProps) {
  return (
    <div className="flex h-full flex-col">
      <Transcript items={thread.items} plan={thread.plan} repos={repos} onAnswer={onAnswer} />
      <div className="flex justify-center px-10 pt-3 pb-5.5">
        <div className="flex w-full max-w-3xl flex-col">
          {limitNotice && <div className="mb-3">{limitNotice}</div>}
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
            files={files}
            multiRepo={multiRepo}
          />
          <ComposerOptions
            repoChip={repoChip}
            threadModeChip={<WorktreeToggle on={thread.mode === "worktree"} />}
            agentChip={agentChip}
            modeLabel="Supervised"
          />
        </div>
      </div>
    </div>
  );
}
