import { spawn } from "node:child_process";
import type { DesktopBridge } from "@nok/client-runtime";
import type { Logger } from "@nok/daemon/log";
import { type BrowserWindow, ipcMain, Notification, shell } from "electron";
import { CHANNELS } from "./channels.ts";
import { editorCommand } from "./editor.ts";
import { ExternalUrl, Notice, OpenInEditor, RevealPath } from "./ipc-schema.ts";
import { isAppUrl } from "./web-path.ts";

export interface IpcContext {
  info: Pick<DesktopBridge, "daemon" | "app">;
  window: () => BrowserWindow | undefined;
  /** Only pages from these origins may call in. */
  appOrigins: string[];
  log: Logger;
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "ignore", detached: true });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

async function openInEditor(raw: unknown): Promise<void> {
  const { path, line, editor } = OpenInEditor.parse(raw);
  if (editor === "system") {
    const error = await shell.openPath(path);
    if (error) throw new Error(error);
    return;
  }
  const cmd = editorCommand(editor, path, line);
  try {
    await run(cmd.command, cmd.args);
  } catch (err) {
    if (process.platform !== "darwin") throw err;
    await run("open", ["-a", cmd.macApp, path]);
  }
}

// Kept so a notice isn't collected before it's clicked.
const live = new Set<Notification>();

function notify(ctx: IpcContext, raw: unknown): void {
  const notice = Notice.safeParse(raw);
  if (!notice.success || !Notification.isSupported()) return;
  const win = ctx.window();
  if (win?.isFocused()) return;
  const n = new Notification({ title: notice.data.title, body: notice.data.body ?? "" });
  live.add(n);
  n.on("close", () => live.delete(n));
  n.on("click", () => {
    live.delete(n);
    const target = ctx.window();
    if (!target) return;
    if (target.isMinimized()) target.restore();
    target.show();
    target.focus();
    if (notice.data.threadId) target.webContents.send(CHANNELS.openThread, notice.data.threadId);
  });
  n.show();
}

export function registerIpc(ctx: IpcContext): void {
  const trusted = (url: string | undefined) => isAppUrl(url, ctx.appOrigins);
  const guard =
    <A extends unknown[], R>(name: string, fn: (...args: A) => R) =>
    (event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent, ...args: A): R => {
      if (!trusted(event.senderFrame?.url)) {
        ctx.log.warn("ipc refused", { channel: name });
        throw new Error("Refused.");
      }
      return fn(...args);
    };

  ipcMain.on(CHANNELS.info, (event) => {
    event.returnValue = trusted(event.senderFrame?.url) ? ctx.info : null;
  });
  ipcMain.handle(CHANNELS.openInEditor, guard("openInEditor", openInEditor));
  ipcMain.handle(
    CHANNELS.reveal,
    guard("reveal", (raw: unknown) => shell.showItemInFolder(RevealPath.parse(raw))),
  );
  ipcMain.handle(
    CHANNELS.openExternal,
    guard("openExternal", (raw: unknown) => shell.openExternal(ExternalUrl.parse(raw))),
  );
  ipcMain.on(
    CHANNELS.notify,
    guard("notify", (raw: unknown) => notify(ctx, raw)),
  );
}
