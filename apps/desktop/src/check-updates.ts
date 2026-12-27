import { DOWNLOAD_PAGE } from "@nok/contracts";
import { app, type BrowserWindow, dialog, shell } from "electron";
import { findUpdate } from "./updates.ts";

/** Checks because the user asked, so it always answers. */
export async function checkUpdates(win: BrowserWindow | undefined): Promise<void> {
  const show = (options: Electron.MessageBoxOptions) =>
    win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options);
  const version = await findUpdate(app.getVersion()).catch(() => undefined);
  if (version === undefined) {
    await show({
      message: "Couldn't check for updates",
      detail: "Check your connection and try again.",
    });
    return;
  }
  if (version === null) {
    await show({ message: "Nok is up to date", detail: `You have ${app.getVersion()}.` });
    return;
  }
  const { response } = await show({
    message: `Nok ${version} is out`,
    detail: `You have ${app.getVersion()}. Download it, quit Nok and replace the app. Your data stays.`,
    buttons: ["Download", "Later"],
    defaultId: 0,
    cancelId: 1,
  });
  if (response === 0) await shell.openExternal(DOWNLOAD_PAGE);
}
