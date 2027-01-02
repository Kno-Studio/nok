import type { DesktopBridge } from "@nok/client-runtime";
import { BrowserCommand, BrowserLook } from "@nok/contracts";
import type { Logger } from "@nok/daemon/log";
import { type BrowserWindow, dialog, ipcMain, Notification, shell } from "electron";
import type { BrowserHost } from "./browser/host.ts";
import { CHANNELS } from "./channels.ts";
import {
  Area,
  BrowserMove,
  ExternalUrl,
  Notice,
  PointAt,
  RevealPath,
  Sound,
  TabKey,
  WebAddress,
} from "./ipc-schema.ts";
import type { Speech } from "./speech.ts";
import { findUpdate } from "./updates.ts";
import { isAppUrl } from "./web-path.ts";

export interface IpcContext {
  info: Pick<DesktopBridge, "daemon" | "app"> & { speech: boolean; updates: boolean };
  window: () => BrowserWindow | undefined;
  /** Only pages from these origins may call in. */
  appOrigins: string[];
  browser: BrowserHost;
  /** Absent where the system can't turn speech into text. */
  speech: Speech | undefined;
  log: Logger;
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

async function pickFolder(ctx: IpcContext): Promise<string | null> {
  const options: Electron.OpenDialogOptions = {
    buttonLabel: "Open",
    properties: ["openDirectory", "createDirectory"],
  };
  const win = ctx.window();
  const picked = await (win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options));
  return picked.canceled ? null : (picked.filePaths[0] ?? null);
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
  ipcMain.handle(
    CHANNELS.reveal,
    guard("reveal", (raw: unknown) => shell.showItemInFolder(RevealPath.parse(raw))),
  );
  ipcMain.handle(
    CHANNELS.pickFolder,
    guard("pickFolder", () => pickFolder(ctx)),
  );
  ipcMain.handle(
    CHANNELS.openExternal,
    guard("openExternal", (raw: unknown) => shell.openExternal(ExternalUrl.parse(raw))),
  );
  ipcMain.handle(
    CHANNELS.findUpdate,
    guard("findUpdate", () => findUpdate(ctx.info.app.version)),
  );
  const { speech } = ctx;
  ipcMain.handle(
    CHANNELS.speechStart,
    guard("speechStart", () => speech?.start()),
  );
  ipcMain.on(
    CHANNELS.speechSound,
    guard("speechSound", (raw: unknown) => speech?.sound(Sound.parse(raw))),
  );
  ipcMain.on(
    CHANNELS.speechFinish,
    guard("speechFinish", () => speech?.finish()),
  );
  ipcMain.on(
    CHANNELS.speechCancel,
    guard("speechCancel", () => speech?.cancel()),
  );
  ipcMain.on(
    CHANNELS.notify,
    guard("notify", (raw: unknown) => notify(ctx, raw)),
  );

  const { browser } = ctx;
  ipcMain.on(
    CHANNELS.browserPlace,
    guard("browserPlace", (tab: unknown, area: unknown) =>
      browser.place(TabKey.parse(tab), Area.nullable().parse(area)),
    ),
  );
  ipcMain.handle(
    CHANNELS.browserOpen,
    guard("browserOpen", (tab: unknown, url: unknown) =>
      browser.open(TabKey.parse(tab), WebAddress.parse(url)),
    ),
  );
  ipcMain.on(
    CHANNELS.browserMove,
    guard("browserMove", (tab: unknown, move: unknown) =>
      browser.move(TabKey.parse(tab), BrowserMove.parse(move)),
    ),
  );
  ipcMain.on(
    CHANNELS.browserLook,
    guard("browserLook", (tab: unknown, look: unknown) =>
      browser.look(TabKey.parse(tab), BrowserLook.parse(look)),
    ),
  );
  ipcMain.handle(
    CHANNELS.browserPoint,
    guard("browserPoint", (tab: unknown, what: unknown) =>
      browser.point(TabKey.parse(tab), PointAt.nullable().parse(what)),
    ),
  );
  ipcMain.on(
    CHANNELS.browserClose,
    guard("browserClose", (tab: unknown) => browser.close(TabKey.parse(tab))),
  );
  ipcMain.handle(
    CHANNELS.browserStill,
    guard("browserStill", (tab: unknown) => browser.still(TabKey.parse(tab))),
  );
  ipcMain.handle(
    CHANNELS.browserRun,
    guard("browserRun", (tab: unknown, command: unknown) =>
      browser.run(TabKey.parse(tab), BrowserCommand.parse(command)),
    ),
  );
}
