import { activeSpace, changeCount, type ThreadState } from "@nok/client-runtime";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { Tabs, TabsContent } from "@nok/ui/components/tabs";
import type { ToolPane } from "@/lib/layout";
import { paneName } from "@/lib/tools";
import { activeIn, type Tab, tabId } from "@/lib/workbench-tabs";
import { useNok } from "@/state/session";
import { type Scope, selectTab, useTabs } from "@/state/workbench";
import { BrowserPane } from "./BrowserPane";
import { Changes } from "./Changes";
import { CommitsPane } from "./commits/CommitsPane";
import { EmptyPane } from "./EmptyPane";
import { FilesPane } from "./files/FilesPane";
import { FileView } from "./files/FileView";
import { PullsPane } from "./pulls/PullsPane";
import { TerminalView } from "./terminal/TerminalView";
import { WorkbenchHeader } from "./WorkbenchHeader";

/**
 * One pane of tools: the open thread's tabs of those kinds (or the space's, before a thread
 * starts).
 */
export function Workbench({ pane, thread }: { pane: ToolPane; thread?: ThreadState }) {
  const set = useTabs();
  const selected = useNok(activeSpace);
  const spaces = useNok((s) => s.spaces);
  // After a reload the open thread is known by id before it arrives.
  const settled = useNok((s) => s.activeThreadId === (thread?.id ?? null));
  const space = thread ? spaces?.find((s) => s.id === thread.spaceId) : selected;
  const spaceId = settled ? space?.id : undefined;
  const threadId = thread?.id ?? null;
  const count = thread ? changeCount(thread) : 0;
  const tabs = set.tabs.filter((tab) => pane.tools.includes(tab.kind));
  const active = activeIn(set, pane.tools);
  const activeId = active ? tabId(active) : null;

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
        return <BrowserPane scope={scope} id={tab.id} url={tab.url} />;
    }
  };

  return (
    <Tabs
      value={activeId}
      onValueChange={selectTab}
      aria-label={paneName(pane)}
      data-work-pane={pane.id}
      // Clicking anywhere inside puts focus in the pane, so ⌘W knows which one you mean.
      tabIndex={-1}
      className="h-full min-w-0 bg-raised outline-none"
      render={<section />}
    >
      <WorkbenchHeader
        pane={pane}
        tabs={tabs}
        active={active}
        scope={`${spaceId}:${threadId}`}
        changes={count}
      />
      {active && activeId ? (
        <TabsContent
          key={`${spaceId}:${threadId}:${activeId}`}
          value={activeId}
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
        <EmptyPane pane={pane} />
      )}
    </Tabs>
  );
}
