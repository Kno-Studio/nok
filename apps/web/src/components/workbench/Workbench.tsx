import { activeSpace, changeCount, type ThreadState } from "@nok/client-runtime";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { Tabs, TabsContent } from "@nok/ui/components/tabs";
import { useEffect } from "react";
import { type Tab, tabId } from "@/lib/workbench-tabs";
import { useNok } from "@/state/session";
import { useTerminals } from "@/state/terminals";
import { type Scope, selectTab, syncTabs, useTabs } from "@/state/workbench";
import { BrowserPane } from "./BrowserPane";
import { Changes } from "./Changes";
import { CommitsPane } from "./commits/CommitsPane";
import { FilesPane } from "./files/FilesPane";
import { FileView } from "./files/FileView";
import { PullsPane } from "./pulls/PullsPane";
import { TerminalView } from "./terminal/TerminalView";
import { WorkbenchHeader } from "./WorkbenchHeader";

/** Changes, terminals and files of the open thread (or the space, before one starts). */
export function Workbench({ thread }: { thread?: ThreadState }) {
  const set = useTabs();
  const terminals = useTerminals();
  const selected = useNok(activeSpace);
  const spaces = useNok((s) => s.spaces);
  // After a reload the open thread is known by id before it arrives.
  const settled = useNok((s) => s.activeThreadId === (thread?.id ?? null));
  const space = thread ? spaces?.find((s) => s.id === thread.spaceId) : selected;
  const spaceId = settled ? space?.id : undefined;
  const threadId = thread?.id ?? null;
  const count = thread ? changeCount(thread) : 0;
  const active = set.tabs.find((t) => tabId(t) === set.active);

  useEffect(() => {
    if (spaceId && terminals) syncTabs({ spaceId, threadId }, terminals);
  }, [spaceId, threadId, terminals]);

  const content = (tab: Tab, scope: Scope) => {
    switch (tab.kind) {
      case "changes":
        return <Changes thread={thread} />;
      case "files":
        return space && <FilesPane space={space} threadId={threadId} version={count} />;
      case "commits":
        return space && <CommitsPane key={space.id} space={space} thread={thread} />;
      case "pulls":
        return <PullsPane space={space ?? undefined} thread={thread} />;
      case "file":
        return <FileView {...scope} file={tab} showRepo={(space?.repos.length ?? 0) > 1} />;
      case "terminal":
        return <TerminalView scope={scope} terminalId={tab.terminalId} />;
      case "browser":
        return <BrowserPane scope={scope} url={tab.url} />;
    }
  };

  return (
    <Tabs
      value={set.active}
      onValueChange={selectTab}
      aria-label="Workbench"
      className="h-full min-w-0 bg-raised"
      render={<section />}
    >
      <WorkbenchHeader set={set} scope={`${spaceId}:${threadId}`} changes={count} />
      {active && set.active ? (
        <TabsContent
          key={`${spaceId}:${threadId}:${set.active}`}
          value={set.active}
          className="flex flex-col"
        >
          {spaceId ? (
            content(active, { spaceId, threadId })
          ) : settled && spaces ? (
            <EmptyState title="No space">Add a space to see its changes and files.</EmptyState>
          ) : (
            <Loading className="px-2 pt-3">
              <SkeletonRows rows={8} icon />
            </Loading>
          )}
        </TabsContent>
      ) : (
        <EmptyState title="No open tabs">
          Open a terminal, browser, files, changes, commits or pull requests with +.
        </EmptyState>
      )}
    </Tabs>
  );
}
