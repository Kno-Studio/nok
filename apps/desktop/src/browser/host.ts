import type { Area, BrowserMove, BrowserPage } from "@nok/client-runtime";
import type { BrowserCommand, BrowserResult } from "@nok/contracts";
import { type BrowserWindow, session, type WebContents, WebContentsView } from "electron";
import { runCommand } from "./commands.ts";
import { mayOpen } from "./rules.ts";

/** Kept apart from the app's own storage, and from the user's real browser. */
const PARTITION = "persist:nok-browser";
const MAX_PAGES = 8;
const OFF_SCREEN = { width: 1280, height: 800 };
/** Chromium's code for a load that another one replaced. */
const ABORTED = -3;

export interface Open {
  view: WebContentsView;
  error: string | null;
  /** The page's own errors, for the agent. */
  problems: string[];
  shown: boolean;
}

export interface BrowserHostOptions {
  window: () => BrowserWindow | undefined;
  appOrigins: readonly string[];
  onPage: (page: BrowserPage) => void;
}

/** The pages of the Browser tabs, one per tab. The least recently used close when there are many. */
export function createBrowserHost({ window, appOrigins, onPage }: BrowserHostOptions) {
  const pages = new Map<string, Open>();
  let guarded = false;

  /** A page gets no camera, location or notifications, and saves no files. */
  function guardSession() {
    if (guarded) return;
    guarded = true;
    const s = session.fromPartition(PARTITION);
    s.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
    s.setPermissionCheckHandler(() => false);
    s.on("will-download", (event) => event.preventDefault());
  }

  const report = (tab: string, { view, error }: Open) => {
    const { webContents: page } = view;
    if (page.isDestroyed()) return;
    onPage({
      tab,
      url: page.getURL(),
      title: page.getTitle(),
      loading: page.isLoading(),
      canGoBack: page.navigationHistory.canGoBack(),
      canGoForward: page.navigationHistory.canGoForward(),
      error,
    });
  };

  function watch(tab: string, open: Open) {
    const page: WebContents = open.view.webContents;
    const changed = () => report(tab, open);
    const refuse = (event: { preventDefault: () => void; url: string }) => {
      if (!mayOpen(event.url, appOrigins)) event.preventDefault();
    };
    page.on("will-frame-navigate", refuse);
    page.on("will-redirect", refuse);
    page.setWindowOpenHandler(({ url }) => {
      if (mayOpen(url, appOrigins)) void page.loadURL(url).catch(() => {});
      return { action: "deny" };
    });
    page.on("will-prevent-unload", (event) => event.preventDefault());
    page.on("did-start-navigation", (e) => {
      if (!e.isMainFrame || e.isSameDocument) return;
      open.error = null;
      open.problems = [];
    });
    page.on("did-fail-load", (_e, code, description, _url, isMainFrame) => {
      if (!isMainFrame || code === ABORTED) return;
      open.error = description || `Error ${code}`;
      changed();
    });
    page.on("render-process-gone", () => {
      open.error = "The page crashed.";
      changed();
    });
    page.on("console-message", ({ level, message }) => {
      if (level === "error") open.problems = [...open.problems, message.slice(0, 500)].slice(-20);
    });
    page.on("did-start-loading", changed);
    page.on("did-stop-loading", changed);
    page.on("did-navigate", changed);
    page.on("did-navigate-in-page", changed);
    page.on("page-title-updated", changed);
  }

  function close(tab: string) {
    const open = pages.get(tab);
    if (!open) return;
    pages.delete(tab);
    window()?.contentView.removeChildView(open.view);
    open.view.webContents.close();
  }

  function ensure(tab: string): Open {
    const found = pages.get(tab);
    if (found) {
      pages.delete(tab);
      pages.set(tab, found);
      return found;
    }
    guardSession();
    const view = new WebContentsView({
      webPreferences: {
        partition: PARTITION,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        // Agents work on pages that aren't on the screen.
        backgroundThrottling: false,
      },
    });
    view.setVisible(false);
    view.setBounds({ x: 0, y: 0, ...OFF_SCREEN });
    window()?.contentView.addChildView(view);
    const open: Open = { view, error: null, problems: [], shown: false };
    pages.set(tab, open);
    watch(tab, open);
    const idle = [...pages].find(([key, p]) => key !== tab && !p.shown);
    if (pages.size > MAX_PAGES && idle) close(idle[0]);
    return open;
  }

  const hide = (open: Open) => {
    open.shown = false;
    open.view.setVisible(false);
  };

  /** A page only draws while it's visible, so one off the screen goes under the app's own page. */
  async function drawn<T>(open: Open, work: () => Promise<T>): Promise<T> {
    if (!open.shown) {
      window()?.contentView.addChildView(open.view, 0);
      open.view.setVisible(true);
    }
    try {
      return await work();
    } finally {
      if (!open.shown) open.view.setVisible(false);
    }
  }

  async function load(tab: string, url: string) {
    if (!mayOpen(url, appOrigins)) throw new Error("Nok's browser can't open that address.");
    // A failed load is told through the page's error.
    await ensure(tab)
      .view.webContents.loadURL(url)
      .catch(() => {});
  }

  return {
    place(tab: string, area: Area | null) {
      const open = pages.get(tab);
      const win = window();
      if (!open || !win) return;
      if (!area || area.width < 1 || area.height < 1) return hide(open);
      const zoom = win.webContents.getZoomFactor();
      const [x, y] = [Math.round(area.x * zoom), Math.round(area.y * zoom)];
      open.view.setBounds({
        x,
        y,
        width: Math.round((area.x + area.width) * zoom) - x,
        height: Math.round((area.y + area.height) * zoom) - y,
      });
      if (!open.shown) {
        win.contentView.addChildView(open.view);
        open.view.setVisible(true);
      }
      open.shown = true;
    },
    open: load,
    move(tab: string, move: BrowserMove) {
      const page = pages.get(tab)?.view.webContents;
      if (move === "back") page?.navigationHistory.goBack();
      else if (move === "forward") page?.navigationHistory.goForward();
      else if (move === "reload") page?.reload();
      else page?.stop();
    },
    close,
    async still(tab: string): Promise<string | null> {
      const open = pages.get(tab);
      if (!open?.shown) return null;
      const image = await open.view.webContents.capturePage().catch(() => null);
      return image && !image.isEmpty()
        ? `data:image/jpeg;base64,${image.toJPEG(80).toString("base64")}`
        : null;
    },
    async run(
      tab: string,
      command: BrowserCommand,
    ): Promise<{ result: BrowserResult } | { error: string }> {
      try {
        const open = ensure(tab);
        const result = await runCommand(open, command, {
          load: (url) => load(tab, url),
          drawn: (work) => drawn(open, work),
        });
        return { result };
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
    hideAll() {
      for (const open of pages.values()) hide(open);
    },
    closeAll() {
      for (const tab of [...pages.keys()]) close(tab);
    },
  };
}

export type BrowserHost = ReturnType<typeof createBrowserHost>;
