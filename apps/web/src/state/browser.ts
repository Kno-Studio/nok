import { type BrowserPage, desktopBridge } from "@nok/client-runtime";
import { useEffect } from "react";
import { createStore, useStore } from "@/lib/store";
import { carryOut, type Pages } from "./agent-browser";
import { getSession } from "./session";
import { addPopup, dropPopup, keepPage, pageKey, type Scope } from "./workbench";

/** The desktop app's browser; a plain browser tab has none. */
export const browserBridge = () => desktopBridge()?.browser;

const pages = createStore<Pages>({ byTab: {}, openers: {}, byAgent: [] });

export const usePage = (scope: Scope, id: string | undefined): BrowserPage | undefined =>
  useStore(pages, (s) => s.byTab[pageKey(scope, id)]);

/** Follows the pages and does what agents ask of them. Mounted once. */
export function useBrowserFeed() {
  useEffect(() => {
    const bridge = browserBridge();
    if (!bridge) return;
    const offPage = bridge.onPage((page) => {
      pages.set((s) => ({ byTab: { ...s.byTab, [page.tab]: page } }));
      if (/^https?:/.test(page.url)) keepPage(page.tab, page.url, page.title);
    });
    const offTab = bridge.onTab((news) => {
      const { tab } = news;
      if (news.kind === "opened") {
        pages.set((s) => ({
          openers: { ...s.openers, [tab]: news.opener },
          byAgent: news.byAgent ? [...s.byAgent, tab] : s.byAgent,
        }));
        addPopup(news);
        return;
      }
      const { [tab]: _page, ...byTab } = pages.get().byTab;
      pages.set({ byTab });
      if (news.closed) dropPopup(tab, pages.get().openers[tab]);
    });
    const offCommands = getSession().onBrowser((msg) => {
      // The daemon tells the agent when no answer comes.
      carryOut(bridge, pages, msg).catch(() => {});
    });
    return () => {
      offPage();
      offTab();
      offCommands();
    };
  }, []);
}
