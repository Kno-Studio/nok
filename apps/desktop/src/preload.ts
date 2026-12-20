import type { DesktopBridge, ShortcutId } from "@nok/client-runtime";
import { contextBridge, type IpcRendererEvent, ipcRenderer } from "electron";
import { CHANNELS } from "./channels.ts";

const info = ipcRenderer.sendSync(CHANNELS.info) as Pick<DesktopBridge, "daemon" | "app"> | null;

function listen<T>(channel: string, listener: (value: T) => void): () => void {
  const wrapped = (_event: IpcRendererEvent, value: T) => listener(value);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

if (info) {
  const bridge: DesktopBridge = {
    daemon: info.daemon,
    app: info.app,
    openInEditor: (path, line, editor) =>
      ipcRenderer.invoke(CHANNELS.openInEditor, { path, line, editor }),
    revealInFinder: (path) => ipcRenderer.invoke(CHANNELS.reveal, path),
    notify: (notice) => ipcRenderer.send(CHANNELS.notify, notice),
    openExternal: (url) => ipcRenderer.invoke(CHANNELS.openExternal, url),
    onOpenThread: (listener) => listen<string>(CHANNELS.openThread, listener),
    onShortcut: (listener) => listen<ShortcutId>(CHANNELS.shortcut, listener),
  };
  contextBridge.exposeInMainWorld("nok", bridge);
}
