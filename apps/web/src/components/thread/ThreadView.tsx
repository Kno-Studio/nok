import { openQuestions, subthreadsOf, type ThreadState } from "@nok/client-runtime";
import type { Approval, Space } from "@nok/contracts";
import { EdgeFade } from "@nok/ui/components/edge-fade";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { useMemo, useRef } from "react";
import { useHeight } from "@/hooks/useHeight";
import { otherReady, planName } from "@/lib/agents";
import { typedAnswer } from "@/lib/questions";
import { messageActions } from "@/state/messages";
import { getSession, useNok } from "@/state/session";
import { Composer } from "./Composer";
import { ComposerOptions } from "./ComposerOptions";
import { LimitNotice } from "./LimitNotice";
import { PlanApproval } from "./PlanApproval";
import { RunningJobs } from "./RunningJobs";
import { StatusLine } from "./StatusLine";
import { SubthreadBar } from "./SubthreadBar";
import { COLUMN, Transcript } from "./Transcript";

const RESUME_PROMPT = "Continue.";

interface ThreadViewProps {
  thread: ThreadState;
  space: Space;
  notice: string | null;
  canSend: boolean;
}

export function ThreadView({ thread, space, notice, canSend }: ThreadViewProps) {
  const session = getSession();
  const dock = useRef<HTMLDivElement>(null);
  const dockHeight = useHeight(dock);
  const plan = useNok((s) => planName(s.agents, thread.agent));
  const other = useNok((s) => otherReady(s.agents, thread.agent));
  const threads = useNok((s) => s.threads);
  const subthreads = useMemo(() => subthreadsOf(threads, thread.id), [threads, thread.id]);
  // Paths in tool rows are shown relative to where the thread works (its worktrees, if any).
  const repos = thread.repos.length
    ? thread.repos.map((r) => ({ name: r.name, path: r.path }))
    : space.repos;
  const isMain = thread.parent === null;
  const actions = useMemo(
    () => (isMain && canSend ? messageActions(thread.id) : undefined),
    [isMain, canSend, thread.id],
  );
  const running = thread.status === "running" || thread.status === "waiting";
  const planReady =
    isMain &&
    thread.planning &&
    thread.status === "idle" &&
    thread.items.some((it) => it.kind === "assistant" || it.kind === "tools");

  const asking = isMain && canSend ? openQuestions(thread) : null;
  const waiting = thread.items.find((it) => it.kind === "approval")?.approval;
  const respond = ({ id, questions }: Approval, text: string) => {
    const answers = questions && typedAnswer(questions, text);
    if (answers) session.answerApproval(id, "allow", { answers });
    else session.answerApproval(id, "deny", { reason: text });
  };

  return (
    <div className="relative flex h-full flex-col">
      <Transcript
        key={thread.id}
        items={thread.items}
        subthreads={subthreads}
        plan={thread.plan}
        repos={repos}
        dockHeight={dockHeight}
        running={running}
        startedAt={running ? thread.turnStartedAt : null}
        actions={actions}
        asking={asking}
        onAnswer={session.answerApproval}
        onReply={session.sendMessage}
        onStop={session.interrupt}
      />
      <EdgeFade side="top" />
      <EdgeFade side="bottom" style={{ height: dockHeight }} />
      <div ref={dock} className="pointer-events-none absolute inset-x-0 bottom-0 px-8 pt-8 pb-4">
        <div className={`${COLUMN} mx-auto flex flex-col gap-2 *:pointer-events-auto`}>
          {thread.status === "paused" && (
            <LimitNotice
              plan={plan}
              agent={thread.agent}
              other={other}
              onContinueWith={(agent) => session.continueWith(agent, RESUME_PROMPT)}
              limit={thread.limit}
              scheduled={thread.scheduled}
              onResumeAt={(at) =>
                session.run(
                  session.request("thread.schedule", {
                    threadId: thread.id,
                    prompt: RESUME_PROMPT,
                    at,
                  }),
                )
              }
              onStop={() =>
                session.run(session.request("thread.unschedule", { threadId: thread.id }))
              }
            />
          )}
          {notice && <NoticeRow tone="danger">{notice}</NoticeRow>}
          {planReady && canSend && !asking && (
            <PlanApproval permission={thread.permission} onApprove={session.approvePlan} />
          )}
          <div className="rounded-row glass px-1 empty:hidden">
            <StatusLine thread={thread} />
          </div>
          <RunningJobs threadId={thread.id} />
          {thread.parent ? (
            <SubthreadBar thread={thread} running={running} />
          ) : (
            <Composer
              key={thread.id}
              draft={thread.id}
              size="reply"
              label="Reply"
              placeholder={
                waiting
                  ? waiting.questions
                    ? "Or answer here"
                    : "Reply to decline and say what to do instead"
                  : "Reply, or steer the agent"
              }
              running={running}
              onStop={session.interrupt}
              onRespond={waiting && canSend ? (text) => respond(waiting, text) : undefined}
              enterDoes={waiting ? (waiting.questions ? "answer" : "decline") : undefined}
              onSubmit={canSend ? session.sendMessage : undefined}
              files={() =>
                session.request("repo.files", { spaceId: space.id }).then((r) => r.files)
              }
              multiRepo={space.repos.length > 1}
              options={
                <ComposerOptions
                  space={space}
                  model={thread.model}
                  effort={thread.effort}
                  agent={thread.agent}
                  permission={thread.permission}
                  planning={thread.planning}
                  worktree={thread.mode === "worktree" ? { on: true } : null}
                />
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
