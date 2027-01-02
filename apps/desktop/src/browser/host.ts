import { randomUUID } from "node:crypto";
import type {
  Area,
  BrowserMove,
  BrowserPage,
  BrowserTabNews,
  PointAt,
  Pointed,
} from "@nok/client-runtime";
import {
  type BrowserCommand,
  type BrowserLook,
  type BrowserResult,
  DEFAULT_LOOK,
  screenOf,
} from "@nok/contracts";
import {
  type BrowserWindow,
  session,
  type WebContents,
  WebContentsView,
  type WebPreferences,
} from "electron";
import { runCommand } from "./commands.ts";
import { createDevtools, type Devtools } from "./devtools.ts";
import { createInput } from "./input.ts";
import { createJournal, type Journal } from "./journal.ts";
import { createReader, type Reader } from "./page.ts";
import type { Spot } from "./page-script.ts";
import { createPointer } from "./point.ts";
import { mayOpen } from "./rules.ts";

/** Kept apart from the app's own storage, and from the user's real browser. */
const PARTITION = "persist:nok-browser";
const MAX_PAGES = 12;
/** A page that opens more windows than this in ten seconds is being a nuisance. */
const MAX_POPUPS = 4;
const OFF_SCREEN = { width: 1280, height: 800 };
/** Chromium's code for a load that another one replaced. */
const ABORTED = -3;
/** Electron's own event for a page's alert or confirm. test:browser notices if it changes. */
const RUN_DIALOG = "-run-dialog";

const PREFERENCES: WebPreferences = {
  partition: PARTITION,
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  webSecurity: true,
  // Agents work on pages that aren't on the screen.
  backgroundThrottling: false,
};

export interface Open {
  view: WebContentsView;
  /** The tab whose page opened this one. */
  opener: string | null;
  look: BrowserLook;
  /** When its own page opened windows lately. */
  popups: number[];
  error: string | null;
  journal: Journal;
  /** Set once the journal is being written. */
  recording: Promise<void> | null;
  shown: boolean;
  devtools: Devtools;
  reader: Reader;
  input: ReturnType<typeof createInput>;
  pointer: ReturnType<typeof createPointer>;
  /** What an agent is doing now; null while the page is the user's. */
  acting: BrowserCommand["action"] | null;
  /** The user was in the app itself when the agent began. */
  typing: boolean;
  /** What happened during it, for the agent. */
  notes: string[];
  /** The field an agent's click made the page ask for files with. */
  chooser: { backendNodeId: number; session?: string } | null;
  /** What the agent points at, until it does something else. */
  pointing: Spot | null;
  /** Commands wait for the one before. */
  queue: Promise<unknown>;
}

/** How much smaller a page is drawn than the screen it's on. */
function scaleOf(view: WebContentsView, look: BrowserLook): number {
  const screen = screenOf(look);
  return screen ? view.getBounds().width / screen.width : 1;
}

export interface BrowserHostOptions {
  window: () => BrowserWindow | undefined;
  appOrigins: readonly string[];
  onPage: (page: BrowserPage) => void;
  /** Tabs that pages open and close themselves, and ones closed to save memory. */
  onTab: (news: BrowserTabNews) => void;
}

/** The pages of the Browser tabs, one per tab. The least recently used close when there are many. */
export function createBrowserHost({ window, appOrigins, onPage, onTab }: BrowserHostOptions) {
  const pages = new Map<string, Open>();
  let guarded = false;

  /** A page gets no camera, location or notifications, and the user says where a file goes. */
  function guardSession() {
    if (guarded) return;
    guarded = true;
    const s = session.fromPartition(PARTITION);
    s.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
    s.setPermissionCheckHandler(() => false);
    s.on("will-download", (event, item, page) => {
      const open = [...pages.values()].find((p) => p.view.webContents === page);
      if (open?.shown && !open.acting) return;
      event.preventDefault();
      open?.notes.push(
        `The page tried to download ${item.getFilename()}. Only the user can do that.`,
      );
    });
  }

  const report = (tab: string, { view, look, error }: Open) => {
    const { webContents: page } = view;
    if (page.isDestroyed()) return;
    onPage({
      tab,
      url: page.getURL(),
      title: page.getTitle(),
      loading: page.isLoading(),
      canGoBack: page.navigationHistory.canGoBack(),
      canGoForward: page.navigationHistory.canGoForward(),
      look,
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
    page.setWindowOpenHandler(({ url, disposition }) => {
      const now = Date.now();
      open.popups = open.popups.filter((at) => now - at < 10_000);
      const blank = url === "" || url === "about:blank";
      if ((!blank && !mayOpen(url, appOrigins)) || open.popups.length >= MAX_POPUPS) {
        return { action: "deny" };
      }
      open.popups.push(now);
      return {
        action: "allow",
        outlivesOpener: true,
        overrideBrowserWindowOptions: { webPreferences: PREFERENCES },
        createWindow: (options) =>
          popUp(tab, open, options, { url, behind: disposition === "background-tab" }),
      };
    });
    // The page called window.close(). Electron leaves the rest to whoever holds the view.
    (page as NodeJS.EventEmitter).on("close", () => {
      if (pages.get(tab) !== open) return;
      forget(tab, open, true);
      setImmediate(() => page.close());
    });
    page.on("will-prevent-unload", (event) => event.preventDefault());
    page.on("did-start-navigation", (e) => {
      if (!e.isMainFrame || e.isSameDocument) return;
      open.error = null;
      open.journal.newPage();
      open.pointer.stop();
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
    page.on("console-message", ({ level, message, sourceId, lineNumber }) =>
      open.journal.log(level, message, sourceId, lineNumber),
    );
    // A real click takes the keyboard too, and the user may be typing to the agent.
    page.on("focus", () => {
      if (open.typing) window()?.webContents.focus();
    });
    watchQuestions(open);
    page.on("did-start-loading", changed);
    page.on("did-stop-loading", changed);
    page.on("did-navigate", () => {
      changed();
      // A window that a page opened has a page from the start.
      void record(open);
    });
    page.on("did-navigate-in-page", changed);
    page.on("page-title-updated", changed);
  }

  /** While an agent acts, nobody is there to answer what the page asks. */
  function watchQuestions(open: Open) {
    const { devtools } = open;
    // Electron also puts up a box for each, and leaves it there once the question is answered.
    const page: NodeJS.EventEmitter = open.view.webContents;
    const boxes = page.listeners(RUN_DIALOG);
    page.removeAllListeners(RUN_DIALOG);
    page.on(RUN_DIALOG, (...args) => {
      if (!open.acting) for (const box of boxes) box.apply(page, args);
    });
    devtools.on("Page.javascriptDialogOpening", ({ type, message }, session) => {
      if (!open.acting) return;
      const accept =
        type === "alert" || (open.acting.kind === "click" && open.acting.accept === true);
      const said = String(message).slice(0, 500);
      if (type !== "beforeunload") {
        open.notes.push(
          type === "alert"
            ? `The page said: "${said}"`
            : `The page asked: "${said}" and was told ${accept ? "OK" : "Cancel. To answer OK, click again with accept"}.`,
        );
      }
      devtools
        .send("Page.handleJavaScriptDialog", { accept: accept || type === "beforeunload" }, session)
        .catch(() => {});
    });
    devtools.on("Page.fileChooserOpened", ({ backendNodeId }, session) => {
      if (typeof backendNodeId !== "number") return;
      open.chooser = { backendNodeId, session };
      open.notes.push("The page asks for a file. Give it one with nok_browser_upload.");
    });
  }

  /** Tells the page the size of its screen. The pane draws it smaller when that doesn't fit. */
  async function fitScreen({ view, look, devtools }: Open) {
    const screen = screenOf(look);
    await devtools.connect();
    if (!screen) return void (await devtools.send("Emulation.clearDeviceMetricsOverride"));
    await devtools.send("Emulation.setDeviceMetricsOverride", {
      ...screen,
      deviceScaleFactor: 0,
      mobile: look.size !== "laptop",
      scale: scaleOf(view, look),
      // Or it grows the view itself to the whole screen.
      dontSetVisibleSize: true,
    });
  }

  async function show(tab: string, next: Partial<BrowserLook>) {
    const open = pages.get(tab);
    if (!open) return;
    const before = open.look;
    open.look = { ...before, ...next };
    if (!open.shown) open.view.setBounds({ x: 0, y: 0, ...(screenOf(open.look) ?? OFF_SCREEN) });
    await fitScreen(open);
    if (open.look.theme !== before.theme) {
      const { theme } = open.look;
      await open.devtools.tellAll("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: theme === "system" ? "" : theme }],
      });
    }
    report(tab, open);
  }

  /** Gives a window that a page opened a tab of its own, which the page can still talk to. */
  function popUp(
    opener: string,
    from: Open,
    options: object,
    { url, behind }: { url: string; behind: boolean },
  ): WebContents {
    const view = new WebContentsView(options);
    const id = randomUUID().slice(0, 8);
    const tab = `${opener.split("#")[0]}#${id}`;
    const byAgent = from.acting !== null;
    if (byAgent) from.notes.push(`The page opened a new tab, ${id}.`);
    onTab({ kind: "opened", tab, opener, url, byAgent, behind });
    adopt(tab, view, opener);
    return view.webContents;
  }

  function forget(tab: string, { view, pointer }: Open, closed: boolean) {
    pointer.stop();
    pages.delete(tab);
    window()?.contentView.removeChildView(view);
    onTab({ kind: "gone", tab, closed });
  }

  function close(tab: string) {
    const open = pages.get(tab);
    if (!open) return;
    const page = open.view.webContents;
    forget(tab, open, false);
    page.close();
  }

  function ensure(tab: string): Open {
    const found = pages.get(tab);
    if (found) {
      pages.delete(tab);
      pages.set(tab, found);
      return found;
    }
    guardSession();
    return adopt(tab, new WebContentsView({ webPreferences: PREFERENCES }), null);
  }

  function adopt(tab: string, view: WebContentsView, opener: string | null): Open {
    view.setVisible(false);
    view.setBounds({ x: 0, y: 0, ...OFF_SCREEN });
    window()?.contentView.addChildView(view);
    const devtools = createDevtools(view.webContents);
    const reader = createReader(devtools);
    const open: Open = {
      view,
      opener,
      look: DEFAULT_LOOK,
      popups: [],
      error: null,
      journal: createJournal(devtools),
      recording: null,
      shown: false,
      devtools,
      reader,
      pointer: createPointer(devtools, reader, () => view.webContents.getURL()),
      input: createInput(devtools, () => scaleOf(view, open.look)),
      acting: null,
      typing: false,
      notes: [],
      chooser: null,
      pointing: null,
      queue: Promise.resolve(),
    };
    pages.set(tab, open);
    watch(tab, open);
    // A page that waits for the window it opened stays too.
    const waiting = new Set([...pages.values()].map((p) => p.opener));
    const idle = [...pages].find(
      ([key, p]) => key !== tab && !p.shown && !p.acting && !waiting.has(key),
    );
    if (pages.size > MAX_PAGES && idle) close(idle[0]);
    return open;
  }

  const gone = (open: Open) => ![...pages.values()].includes(open);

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
      if (!open.shown && !gone(open)) open.view.setVisible(false);
    }
  }

  /** Keeps what the page asks for, from now on. */
  function record(open: Open): Promise<void> {
    const start = async () => {
      await open.devtools.connect();
      await open.journal.start();
      await open.devtools.tellAll("Network.enable", {
        maxTotalBufferSize: 20_000_000,
        maxResourceBufferSize: 2_000_000,
      });
    };
    open.recording ??= start().catch(() => {
      open.recording = null;
    });
    return open.recording;
  }

  /** Carries out one command, with the page drawn and its questions answered. */
  async function carryOut(tab: string, command: BrowserCommand): Promise<BrowserResult> {
    const open = ensure(tab);
    const { kind } = command.action;
    const go = () =>
      runCommand(
        open,
        command,
        (url) => load(tab, url),
        (look) => show(tab, look),
      );
    if (kind === "state") return go();
    const app = window()?.webContents;
    open.typing = app?.isFocused() === true;
    open.acting = command.action;
    open.notes = [];
    try {
      // A tab that never had a page has nothing to connect to.
      if (kind === "open" && !open.view.webContents.getURL()) {
        return await drawn(open, go);
      }
      await open.devtools.connect();
      const choosing = (enabled: boolean) =>
        open.devtools.send("Page.setInterceptFileChooserDialog", { enabled });
      if (kind === "click" || kind === "press") await choosing(true);
      try {
        return await drawn(open, go);
      } finally {
        if ((kind === "click" || kind === "press") && !gone(open)) await choosing(false);
      }
    } finally {
      if (open.typing && !gone(open) && open.view.webContents.isFocused()) app?.focus();
      open.acting = null;
      open.typing = false;
    }
  }

  async function load(tab: string, url: string) {
    if (!mayOpen(url, appOrigins)) throw new Error("Nok's browser can't open that address.");
    const open = ensure(tab);
    const page = open.view.webContents;
    if (!page.getURL()) {
      // There has to be a page before its requests can be followed.
      await page.loadURL("about:blank").catch(() => {});
      await record(open);
      page.once("did-navigate", () => page.navigationHistory.removeEntryAtIndex(0));
    }
    // A failed load is told through the page's error.
    await page.loadURL(url).catch(() => {});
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
      if (screenOf(open.look)) fitScreen(open).catch(() => {});
      if (!open.shown) {
        win.contentView.addChildView(open.view);
        open.view.setVisible(true);
      }
      open.shown = true;
    },
    open: load,
    look(tab: string, look: BrowserLook) {
      show(tab, look).catch(() => {});
    },
    move(tab: string, move: BrowserMove) {
      const page = pages.get(tab)?.view.webContents;
      if (move === "back") page?.navigationHistory.goBack();
      else if (move === "forward") page?.navigationHistory.goForward();
      else if (move === "reload") page?.reload();
      else if (move === "inspect") page?.openDevTools({ mode: "detach" });
      else page?.stop();
    },
    close,
    /** Waits for the user to point at something; null when they don't. */
    async point(tab: string, what: PointAt | null): Promise<Pointed | null> {
      const open = pages.get(tab);
      if (!open) return null;
      if (!what) {
        open.pointer.stop();
        return null;
      }
      open.view.webContents.focus();
      const found = await open.pointer.start(what);
      // The user writes about it next.
      if (found) window()?.webContents.focus();
      return found;
    },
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
      const open = ensure(tab);
      const turn = open.queue.then(() => carryOut(tab, command));
      open.queue = turn.catch(() => {});
      try {
        const result = await turn;
        return { result };
      } catch (err) {
        // A sign-in window closes itself when it's done.
        if (gone(open)) {
          const notes = [...open.notes, "The tab closed itself."];
          return { result: { url: "", title: "", notes } };
        }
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
