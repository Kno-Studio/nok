import { type BrowserPage, desktopBridge } from "@nok/client-runtime";
import type { BrowserPush } from "@nok/contracts";
import { useEffect } from "react";
import { createStore, useStore } from "@/lib/store";
import { getSession } from "./session";
import { keepPage, type Scope, scopeKey, showAgentPage } from "./workbench";

/** The desktop app's browser; a plain browser tab has none. */
export const browserBridge = () => desktopBridge()?.browser;

const pages = createStore<{ byTab: Record<string, BrowserPage> }>({ byTab: {} });

export const usePage = (scope: Scope): BrowserPage | undefined =>
  useStore(pages, (s) => s.byTab[scopeKey(scope)]);

async function carryOut({ requestId, spaceId, threadId, command }: BrowserPush) {
  const bridge = browserBridge();
  if (!bridge) return;
  const session = getSession();
  await session.request("browser.accept", { requestId });
  const scope = { spaceId, threadId };
  if (command.action.kind === "open") showAgentPage(scope, command.action.url);
  const outcome = await bridge
    .run(scopeKey(scope), command)
    .catch((e: Error) => ({ error: e.message }));
  await session.request("browser.finish", { requestId, outcome });
}

/** Follows the pages and does what agents ask of them. Mounted once. */
export function useBrowserFeed() {
  useEffect(() => {
    const bridge = browserBridge();
    if (!bridge) return;
    const offPage = bridge.onPage((page) => {
      pages.set((s) => ({ byTab: { ...s.byTab, [page.tab]: page } }));
      if (/^https?:/.test(page.url)) keepPage(page.tab, page.url, page.title);
    });
    const offCommands = getSession().onBrowser((msg) => {
      // The daemon tells the agent when no answer comes.
      carryOut(msg).catch(() => {});
    });
    return () => {
      offPage();
      offCommands();
    };
  }, []);
}
