import { randomBytes } from "node:crypto";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createLogger } from "@nok/daemon/log";
import { type RunningDaemon, startDaemon } from "@nok/daemon/start";
import { app, BrowserWindow, dialog, Menu } from "electron";
import { createBrowserHost } from "./browser/host.ts";
import { CHANNELS } from "./channels.ts";
import { checkUpdates } from "./check-updates.ts";
import { watchFingers } from "./fingers.ts";
import { registerIpc } from "./ipc.ts";
import { type Launch, playLaunch } from "./launch/window.ts";
import { buildMenu } from "./menu.ts";
import { APP_ORIGIN, bundlePaths, nokDir } from "./paths.ts";
import { registerScheme, serveWeb } from "./protocol.ts";
import { loginShellPath, mergePath } from "./shell-path.ts";
import { createSpeech } from "./speech.ts";
import { createWindow, saveWindow, windowDisplay, windowStatePath } from "./window.ts";
import { isFirstLaunch } from "./window-state.ts";

const devUrl = process.env.NOK_DEV_URL;
// `pnpm dev` already runs a daemon; a second one on the same data would clash with it.
const sharedDaemon =
  !app.isPackaged && process.env.NOK_DEV_DAEMON_URL
    ? { url: process.env.NOK_DEV_DAEMON_URL, token: process.env.NOK_TOKEN ?? "" }
    : undefined;
const paths = bundlePaths(dirname(fileURLToPath(import.meta.url)));
const log = createLogger({ name: "desktop.log" });
let daemon: RunningDaemon | undefined;
let win: BrowserWindow | undefined;
let launch: Launch | undefined;
const appOrigins = devUrl ? [new URL(devUrl).origin] : [APP_ORIGIN];
const browser = createBrowserHost({
  window: () => win,
  appOrigins,
  onPage: (page) => win?.webContents.send(CHANNELS.browserPage, page),
  onTab: (news) => win?.webContents.send(CHANNELS.browserTab, news),
});
const speech = createSpeech(paths.speech, (news) =>
  win?.webContents.send(CHANNELS.speechNews, news),
);
// Releases are only for the Mac.
const updates = app.isPackaged && process.platform === "darwin";
const statePath = () => windowStatePath(nokDir());

registerScheme();
// Development only: a separate profile (and instance lock) so a dev build can run next to Nok.
if (!app.isPackaged && process.env.NOK_USER_DATA)
  app.setPath("userData", process.env.NOK_USER_DATA);

function openWindow(info: { url: string; token: string }) {
  win = createWindow({
    url: devUrl ?? `${APP_ORIGIN}/`,
    preload: paths.preload,
    statePath: statePath(),
    appOrigins,
    launch,
  });
  // A reload forgets where the pages were.
  win.webContents.on("did-start-navigation", (e) => {
    if (e.isMainFrame && !e.isSameDocument) {
      browser.hideAll();
      speech?.cancel();
    }
  });
  win.on("closed", () => {
    win = undefined;
    browser.closeAll();
    speech?.cancel();
  });
  // Only for the first window, not for ones opened later from the Dock.
  launch = undefined;
  log.info("window opened", { dev: Boolean(devUrl), daemonPort: new URL(info.url).port });
}

async function startOwnDaemon() {
  const token = randomBytes(24).toString("hex");
  daemon = await startDaemon({
    port: 0,
    token,
    origins: [APP_ORIGIN],
    commands: { claude: process.env.NOK_CLAUDE_COMMAND, codex: process.env.NOK_CODEX_COMMAND },
    worktreesDir: process.env.NOK_WORKTREES_DIR,
    native: { sqlite: paths.sqlite, migrations: paths.migrations, ripgrep: paths.ripgrep },
    log: createLogger({ name: "daemon.log" }),
  });
  if (!devUrl) serveWeb(paths.web, daemon.port);
  return { url: daemon.url, token };
}

async function start() {
  // Only while Nok is being set up: it's too slow to sit through every time.
  if (isFirstLaunch(statePath())) launch = playLaunch(paths.launch, windowDisplay(statePath()));
  if (app.isPackaged && process.platform !== "win32") {
    process.env.PATH = mergePath(loginShellPath(), process.env.PATH);
  }
  const info = sharedDaemon ?? (await startOwnDaemon());
  registerIpc({
    info: {
      daemon: info,
      app: {
        version: app.getVersion(),
        electron: process.versions.electron,
        platform: process.platform,
      },
      speech: speech !== undefined,
      updates,
    },
    window: () => win,
    appOrigins,
    browser,
    speech,
    log,
  });
  app.setAboutPanelOptions({
    applicationName: "Nok",
    applicationVersion: app.getVersion(),
    version: "",
    copyright: "Copyright © Kno Studio",
  });
  Menu.setApplicationMenu(
    buildMenu({
      run: (id) => {
        const front = BrowserWindow.getFocusedWindow();
        // A sign-in window, say, closes by itself.
        if (id === "close" && front && front !== win) front.close();
        else win?.webContents.send(CHANNELS.shortcut, id);
      },
      checkUpdates: updates ? () => void checkUpdates(win) : undefined,
      dev: !app.isPackaged,
    }),
  );
  watchFingers(paths.fingers, (down) => win?.webContents.send(CHANNELS.fingers, down));
  openWindow(info);
  app.on("activate", () => {
    if (!win) openWindow(info);
  });
}

if (!app.requestSingleInstanceLock()) {
  log.info("another instance is running; focusing it");
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
  app.on("window-all-closed", () => {
    // On macOS the app, and its daemon, stay up for notifications until you quit.
    if (process.platform !== "darwin") app.quit();
  });
  // Stop the daemon (and its terminals) before exiting. app.exit skips the window's close
  // events, so its state is saved here first.
  let quitting = false;
  app.on("before-quit", (event) => {
    if (!daemon) return;
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    if (win) saveWindow(win, statePath());
    void daemon.close().finally(() => app.exit(0));
  });
  app
    .whenReady()
    .then(start)
    .catch((err: unknown) => {
      launch?.stop();
      const message = err instanceof Error ? err.message : String(err);
      log.error("start failed", { error: message });
      dialog.showErrorBox("Nok couldn't start", message);
      app.exit(1);
    });
}
