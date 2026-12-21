import { join } from "node:path";
import { sizes, windowButtons } from "@nok/tokens";
import { type BaseWindowConstructorOptions, BrowserWindow, screen, shell } from "electron";
import { CHANNELS } from "./channels.ts";
import { isAppUrl } from "./web-path.ts";
import { loadState, saveState, type WindowState } from "./window-state.ts";

export interface WindowOptions {
  url: string;
  preload: string;
  statePath: string;
  /** Origins the window may navigate within; everything else opens in the browser. */
  appOrigins: string[];
}

const isWebLink = (url: string) => /^(https?|mailto):/.test(url);

export function saveWindow(win: BrowserWindow, path: string) {
  if (win.isDestroyed()) return;
  const state: WindowState = { bounds: win.getNormalBounds(), maximized: win.isMaximized() };
  saveState(path, state);
}

function trackState(win: BrowserWindow, path: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => saveWindow(win, path);
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(save, 500);
  };
  win.on("resize", later);
  win.on("move", later);
  win.on("close", () => {
    clearTimeout(timer);
    save();
  });
}

/** On macOS the window buttons sit in the app's own header row; elsewhere the frame stays native. */
function titleBar(): BaseWindowConstructorOptions {
  if (process.platform !== "darwin") return {};
  return {
    titleBarStyle: "hiddenInset",
    trafficLightPosition: {
      x: windowButtons.left,
      y: (sizes.header - windowButtons.size) / 2,
    },
  };
}

/** The page drops its inset in full screen, where macOS hides the window buttons. */
function reportFullScreen(win: BrowserWindow) {
  const send = () => win.webContents.send(CHANNELS.fullScreen, win.isFullScreen());
  win.on("enter-full-screen", send);
  win.on("leave-full-screen", send);
  win.webContents.on("did-finish-load", send);
}

export function createWindow({ url, preload, statePath, appOrigins }: WindowOptions) {
  const state = loadState(
    statePath,
    screen.getAllDisplays().map((d) => d.workArea),
  );
  const win = new BrowserWindow({
    ...state.bounds,
    minWidth: 720,
    minHeight: 480,
    show: false,
    title: "Nok",
    ...titleBar(),
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: true,
    },
  });
  if (state.maximized) win.maximize();
  trackState(win, statePath);
  reportFullScreen(win);

  const inApp = (target: string) => isAppUrl(target, appOrigins);
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (isWebLink(target)) void shell.openExternal(target);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, target) => {
    if (inApp(target)) return;
    event.preventDefault();
    if (isWebLink(target)) void shell.openExternal(target);
  });
  win.webContents.on("will-attach-webview", (event) => event.preventDefault());
  win.once("ready-to-show", () => win.show());
  void win.loadURL(url);
  return win;
}

export const windowStatePath = (nokDir: string) => join(nokDir, "desktop", "window.json");
