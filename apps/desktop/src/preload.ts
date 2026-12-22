import type { DesktopBridge, ShortcutId } from "@nok/client-runtime";
import { contextBridge, type IpcRendererEvent, ipcRenderer, webUtils } from "electron";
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
  };
  contextBridge.exposeInMainWorld("nok", bridge);
}
