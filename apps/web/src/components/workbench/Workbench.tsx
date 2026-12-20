import { activeSpace, changeCount, type ThreadState } from "@nok/client-runtime";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@nok/ui/components/tabs";
import { useNok } from "@/state/session";
import { ui, useUi, type WorkbenchTab } from "@/state/ui";
import { ChangeList } from "./ChangeList";
import { CommitBar } from "./CommitBar";
import { FilesPane } from "./files/FilesPane";
import { TerminalPane } from "./terminal/TerminalPane";

function Changes({ thread }: { thread?: ThreadState }) {
  const count = thread ? changeCount(thread) : 0;
  const committable =
    thread?.changes?.reduce((n, r) => n + r.files.filter((f) => f.byThread).length, 0) ?? 0;
  const others = count - committable;
  const branches = [...new Set(thread?.repos.map((r) => r.branch ?? "detached HEAD"))];
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {thread?.changes && count > 0 ? (
          <ChangeList repos={thread.changes} mode={thread.mode} />
        ) : (
          <EmptyState title="No changes">
            {thread
              ? "Edits this thread makes show up here."
              : "Changes show up here once a thread edits files."}
          </EmptyState>
        )}
      </div>
      {thread && thread.repos.length > 0 && (
        <>
          {thread.mode === "local" && others > 0 && (
            <p className="px-4 pt-2 text-sm text-fg-3">
              Files marked yours weren’t edited by this thread and stay out of the commit.
            </p>
          )}
          <CommitBar
            mode={thread.mode}
            branch={branches.length > 1 ? `${branches.length} branches` : (branches[0] ?? null)}
            committable={committable}
            busy={thread.status === "running" || thread.status === "waiting"}
            defaultMessage={thread.title}
          />
        </>
      )}
    </>
  );
}

/** Changes, a terminal and the files of the open thread (or the space, before one starts). */
export function Workbench({ thread }: { thread?: ThreadState }) {
  const tab = useUi((s) => s.workbenchTab);
  const selected = useNok(activeSpace);
  const spaces = useNok((s) => s.spaces);
  const space = thread ? spaces?.find((s) => s.id === thread.spaceId) : selected;
  const threadId = thread?.id ?? null;
  const count = thread ? changeCount(thread) : 0;

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => ui.set({ workbenchTab: value as WorkbenchTab })}
      aria-label="Workbench"
      className="h-full min-w-0 bg-raised"
      render={<section />}
    >
      <TabsList className="h-header shrink-0 px-3">
        <TabsTrigger value="changes">
          Changes
          {count > 0 && <span className="font-mono text-xs font-normal text-fg-3">{count}</span>}
        </TabsTrigger>
        <TabsTrigger value="terminal">Terminal</TabsTrigger>
        <TabsTrigger value="files">Files</TabsTrigger>
      </TabsList>
      <TabsContent value="changes" className="flex flex-col">
        <Changes thread={thread} />
      </TabsContent>
      <TabsContent value="terminal" className="flex flex-col">
        {space ? (
          <TerminalPane key={`${space.id}:${threadId}`} space={space} threadId={threadId} />
        ) : (
          <EmptyState title="No space">Add a space to open a terminal in it.</EmptyState>
        )}
      </TabsContent>
      <TabsContent value="files" className="flex flex-col">
        {space ? (
          <FilesPane
            key={`${space.id}:${threadId}`}
            space={space}
            threadId={threadId}
            version={count}
          />
        ) : (
          <EmptyState title="No space">Add a space to browse its files.</EmptyState>
        )}
      </TabsContent>
    </Tabs>
  );
}
