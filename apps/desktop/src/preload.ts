import type { BrowserPage, DesktopBridge, ShortcutId } from "@nok/client-runtime";
import { contextBridge, type IpcRendererEvent, ipcRenderer, webFrame, webUtils } from "electron";
import { CHANNELS } from "./channels.ts";

const info = ipcRenderer.sendSync(CHANNELS.info) as Pick<DesktopBridge, "daemon" | "app"> | null;

function listen<T>(channel: string, listener: (value: T) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, value: T) => listener(value);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

// Main sends this when the page loads, before the app asks for it.
let fullScreen = false;
listen<boolean>(CHANNELS.fullScreen, (value) => {
  fullScreen = value;
});

if (info) {
  const bridge: DesktopBridge = {
    daemon: info.daemon,
    app: info.app,
    zoom: () => webFrame.getZoomFactor(),
    revealInFinder: (path) => ipcRenderer.invoke(CHANNELS.reveal, path),
    pickFolder: () => ipcRenderer.invoke(CHANNELS.pickFolder),
    pathForFile: (file) => webUtils.getPathForFile(file),
    notify: (notice) => ipcRenderer.send(CHANNELS.notify, notice),
    openExternal: (url) => ipcRenderer.invoke(CHANNELS.openExternal, url),
    onOpenThread: (listener) => listen<string>(CHANNELS.openThread, listener),
    onShortcut: (listener) => listen<ShortcutId>(CHANNELS.shortcut, listener),
    onFullScreen: (listener) => {
      listener(fullScreen);
      return listen<boolean>(CHANNELS.fullScreen, listener);
    },
    onFingers: (listener) => listen<boolean>(CHANNELS.fingers, listener),
    browser: {
      place: (tab, area) => ipcRenderer.send(CHANNELS.browserPlace, tab, area),
      open: (tab, url) => ipcRenderer.invoke(CHANNELS.browserOpen, tab, url),
      move: (tab, move) => ipcRenderer.send(CHANNELS.browserMove, tab, move),
      close: (tab) => ipcRenderer.send(CHANNELS.browserClose, tab),
      still: (tab) => ipcRenderer.invoke(CHANNELS.browserStill, tab),
      run: (tab, command) => ipcRenderer.invoke(CHANNELS.browserRun, tab, command),
      onPage: (listener) => listen<BrowserPage>(CHANNELS.browserPage, listener),
    },
  };
  contextBridge.exposeInMainWorld("nok", bridge);
}
