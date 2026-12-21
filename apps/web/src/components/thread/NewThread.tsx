import { newThreadPermission } from "@nok/client-runtime";
import type { AgentSession, Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { FolderPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { useProfileSpaces } from "@/hooks/useProfileSpaces";
import { getSession, useNok } from "@/state/session";
import { ui, useUi } from "@/state/ui";
import { Composer } from "./Composer";
import { ComposerOptions } from "./ComposerOptions";
import { PickUp, ResumeChip } from "./PickUp";
import { COLUMN } from "./Transcript";

interface NewThreadProps {
  space: Space | null;
  notice: string | null;
  canSend: boolean;
}

/** The start screen: one question, the composer, and recent sessions to pick up. */
export function NewThread({ space, notice, canSend }: NewThreadProps) {
  const session = getSession();
  const spaces = useProfileSpaces();
  const connected = useNok((s) => s.status === "connected");
  const model = useNok((s) => s.newThreadModel);
  const agent = useNok((s) => s.newThreadAgent);
  const permission = useNok(newThreadPermission);
  const worktree = useNok((s) => (space ? s.newThreadModes[space.id] === "worktree" : false));
  const resume = useUi((s) => s.resume);
  const [sessions, setSessions] = useState<AgentSession[]>([]);
  const needsSpace = spaces !== null && spaces.length === 0;

  const spaceId = space?.id;
  useEffect(() => {
    setSessions([]);
    ui.set({ resume: null });
    if (!connected || !spaceId) return;
    session.request("history.sessions", { spaceId }).then(
      (r) => setSessions(r.sessions),
      () => {},
    );
  }, [connected, spaceId, session]);

  const pickUp = (picked: AgentSession) => {
    if (picked.agent !== agent) session.setModel("default", picked.agent);
    ui.set({ resume: picked });
  };

  // Choosing another agent means starting fresh: it can't open the first one's session.
  useEffect(() => {
    if (resume && resume.agent !== agent) ui.set({ resume: null });
  }, [resume, agent]);

  const start = (text: string, images: string[]) => {
    session.startThread(
      text,
      resume
        ? {
            agent: resume.agent,
            sessionId: resume.id,
            cwd: resume.cwd,
            title: resume.title,
            updatedAt: resume.updatedAt,
          }
        : undefined,
      images,
    );
    ui.set({ resume: null });
  };

  return (
    <div className="h-full overflow-y-auto px-8">
      <div className={`${COLUMN} mx-auto flex flex-col gap-6 pt-[18vh] pb-8`}>
        {notice && <NoticeRow tone="danger">{notice}</NoticeRow>}
        <h1 className="text-xl font-semibold text-fg">
          {needsSpace ? "Add a repo to start" : "What should we work on?"}
        </h1>

        {needsSpace ? (
          <div className="flex flex-col items-start gap-4">
            <p className="max-w-lg text-base text-fg-2">
              A space is one or more repos that make up a system, like an API and its web app.
              Threads in it can read, search and edit all of them.
            </p>
            <Button onClick={() => ui.set({ spaceDialog: { open: true } })}>
              <FolderPlus className="size-3.5" strokeWidth={1.75} />
              Add space
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {resume && <ResumeChip session={resume} onClear={() => ui.set({ resume: null })} />}
            <Composer
              key={space?.id}
              draft={`space:${space?.id}`}
              onSubmit={canSend && space ? start : undefined}
              files={
                space
                  ? () => session.request("repo.files", { spaceId: space.id }).then((r) => r.files)
                  : undefined
              }
              multiRepo={(space?.repos.length ?? 0) > 1}
              options={
                <ComposerOptions
                  space={space}
                  model={model}
                  agent={agent}
                  permission={permission}
                  worktree={
                    resume
                      ? null
                      : {
                          on: worktree,
                          onChange: (on) => session.setNewThreadMode(on ? "worktree" : "local"),
                        }
                  }
                />
              }
            />
          </div>
        )}

        {space && !resume && <PickUp sessions={sessions} space={space} onPick={pickUp} />}
      </div>
    </div>
  );
}
