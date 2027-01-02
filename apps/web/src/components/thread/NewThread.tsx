import { hasGit, newThreadPermission } from "@nok/client-runtime";
import type { AgentSession, Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { FolderOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { SceneMenu } from "@/components/SceneMenu";
import { useProfileSpaces } from "@/hooks/useProfileSpaces";
import { greeting } from "@/lib/greeting";
import { repoHolding } from "@/lib/paths";
import { openFolder, pickUp } from "@/state/projects";
import { getSession, useNok } from "@/state/session";
import { ui, useUi } from "@/state/ui";
import { type Blocked, BlockedNotice } from "./BlockedNotice";
import { Composer } from "./Composer";
import { ComposerOptions } from "./ComposerOptions";
import { PickUp, ResumeChip } from "./PickUp";
import { StartLayout } from "./StartLayout";
import { changeScene, StartScene } from "./StartScene";

interface NewThreadProps {
  space: Space | null;
  notice: Blocked | null;
  canSend: boolean;
}

/** The start screen: one question, the composer, and recent sessions to pick up. */
export function NewThread({ space, notice, canSend }: NewThreadProps) {
  const session = getSession();
  const spaces = useProfileSpaces();
  const connected = useNok((s) => s.status === "connected");
  const model = useNok((s) => s.newThreadModel);
  const effort = useNok((s) => s.newThreadEffort);
  const agent = useNok((s) => s.newThreadAgent);
  const permission = useNok(newThreadPermission);
  const planning = useNok((s) => s.nextPlanning);
  const worktree = useNok((s) => (space ? s.newThreadModes[space.id] === "worktree" : false));
  const resume = useUi((s) => s.resume);
  const [sessions, setSessions] = useState<AgentSession[] | null>(null);
  const [asks] = useState(() => greeting(new Date()));
  const needsSpace = spaces !== null && spaces.length === 0;

  const spaceId = space?.id;
  useEffect(() => {
    setSessions(null);
    if (!connected || !spaceId) return;
    session.request("history.sessions", { spaceId }).then(
      (r) => setSessions(r.sessions),
      () => setSessions([]),
    );
  }, [connected, spaceId, session]);

  // A session belongs to its folder, so moving to another space means starting fresh.
  useEffect(() => {
    if (resume && !(space && repoHolding(space, resume.cwd))) ui.set({ resume: null });
  }, [resume, space]);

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
    ui.set({ resume: null, knocked: false });
  };

  return (
    <StartLayout
      backdrop={<StartScene crowded={(sessions?.length ?? 0) > 0} />}
      corner={<SceneMenu trigger={<Button variant="soft" size="sm" />} />}
      onMark={changeScene}
      heading={
        <>
          <h1 className="text-xl font-semibold text-fg">
            {needsSpace ? "Open a folder to start" : asks}
          </h1>
          {notice && <BlockedNotice {...notice} />}
        </>
      }
      below={space && !resume && <PickUp sessions={sessions} space={space} onPick={pickUp} />}
    >
      {needsSpace ? (
        <div className="flex items-center gap-2">
          <Button onClick={() => void openFolder()}>
            <FolderOpen className="size-3.5" strokeWidth={1.75} />
            Open folder
          </Button>
          <Button variant="ghost" onClick={() => ui.set({ spaceDialog: { open: true } })}>
            New space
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
                effort={effort}
                agent={agent}
                permission={permission}
                planning={planning}
                worktree={
                  resume || !space || !hasGit(space)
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
    </StartLayout>
  );
}
