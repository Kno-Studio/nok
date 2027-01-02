import type { BrowserBridge, BrowserPage } from "@nok/client-runtime";
import type { BrowserCommand, BrowserPush, BrowserResult } from "@nok/contracts";
import type { Store } from "@/lib/store";
import { browserTabs, latestBrowser, newBrowserId } from "@/lib/workbench-tabs";
import { getSession } from "./session";
import { closeBrowserTab, pageKey, type Scope, scopeKey, showAgentPage, tabsOf } from "./workbench";

export interface Pages {
  byTab: Record<string, BrowserPage>;
  /** For windows that pages opened: the tab it was. */
  openers: Record<string, string>;
  /** Tabs an agent opened, which it may close. */
  byAgent: string[];
}

/** What an agent calls the tab without an id. */
const FIRST = "main";

/** The tab each thread's agent is on. It lasts a turn: the next starts where the user is. */
const using = new Map<string, { id: string | undefined; turn: number | null }>();

const turnOf = ({ threadId }: Scope) =>
  (threadId && getSession().getState().threads.byId[threadId]?.turnStartedAt) || null;

function currentId(scope: Scope, openers: Pages["openers"]): string | undefined {
  const set = tabsOf(scope);
  const mine = using.get(scopeKey(scope));
  const open = (id: string | undefined) => browserTabs(set).some((t) => t.id === id);
  if (mine && mine.turn === turnOf(scope)) {
    if (open(mine.id)) return mine.id;
    // A sign-in window is done, so back to the page that wanted it.
    const opener = openers[pageKey(scope, mine.id)]?.split("#")[1];
    if (mine.id && open(opener)) return opener;
  }
  return latestBrowser(set)?.id;
}

async function answer(
  bridge: BrowserBridge,
  pages: Store<Pages>,
  scope: Scope,
  command: BrowserCommand,
): Promise<{ result: BrowserResult } | { error: string }> {
  const { action } = command;
  const set = tabsOf(scope);
  const current = currentId(scope, pages.get().openers);
  const use = (id: string | undefined) => {
    using.set(scopeKey(scope), { id, turn: turnOf(scope) });
    return pageKey(scope, id);
  };
  const named = (name: string) => {
    const tab = browserTabs(set).find((t) => (t.id ?? FIRST) === name);
    if (!tab) throw new Error(`There's no tab ${name}. nok_browser_tabs lists them.`);
    return tab;
  };
  /** After a restart a tab is there before its page is. */
  const wake = async (id: string | undefined) => {
    const url = browserTabs(set).find((t) => t.id === id)?.url;
    const key = pageKey(scope, id);
    if (url && !pages.get().byTab[key]) await bridge.open(key, url);
  };

  switch (action.kind) {
    case "tabs": {
      const tabs = browserTabs(set).map(({ id, url, title = "" }) => ({
        id: id ?? FIRST,
        url,
        title,
        current: id === current,
      }));
      return { result: { url: "", title: "", tabs } };
    }
    case "open": {
      const id = action.newTab ? newBrowserId(set) : current;
      const key = use(id);
      if (!browserTabs(set).some((t) => t.id === id)) {
        pages.set((s) => ({ byAgent: [...s.byAgent, key] }));
      }
      showAgentPage(scope, id, action.url);
      return bridge.run(key, command);
    }
    case "switch_tab": {
      const { id } = named(action.tab);
      const key = use(id);
      showAgentPage(scope, id, null);
      await wake(id);
      return bridge.run(key, { ...command, action: { kind: "state" } });
    }
    case "close_tab": {
      const tab = named(action.tab);
      if (!pages.get().byAgent.includes(pageKey(scope, tab.id))) {
        throw new Error("The user opened that tab, so only they can close it.");
      }
      closeBrowserTab(scope, tab);
      return { result: { url: "", title: "" } };
    }
    default:
      await wake(current);
      return bridge.run(use(current), command);
  }
}

/** Does what an agent asked of its thread's browser. */
export async function carryOut(
  bridge: BrowserBridge,
  pages: Store<Pages>,
  { requestId, spaceId, threadId, command }: BrowserPush,
) {
  const session = getSession();
  await session.request("browser.accept", { requestId });
  const outcome = await answer(bridge, pages, { spaceId, threadId }, command).catch((e: Error) => ({
    error: e.message,
  }));
  await session.request("browser.finish", { requestId, outcome });
}
