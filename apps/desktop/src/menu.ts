import type { ShortcutId } from "@nok/client-runtime";
import { app, Menu, type MenuItemConstructorOptions, shell } from "electron";
import { menuShortcut } from "./accelerator.ts";

const REPO_URL = "https://github.com/Kno-Studio/nok";

interface MenuContext {
  run: (id: ShortcutId) => void;
  /** Absent in development, which has nothing to update. */
  checkUpdates: (() => void) | undefined;
  dev: boolean;
}

/**
 * The native menu shows the registry's real shortcuts. The page owns the keys (on macOS it
 * sees them first and stops them; elsewhere the accelerators aren't registered), so a menu
 * click is the only thing sent across.
 */
export function buildMenu({ run, checkUpdates, dev }: MenuContext): Menu {
  const item = (id: ShortcutId, label?: string): MenuItemConstructorOptions => {
    const s = menuShortcut(id);
    return {
      label: label ?? s.label,
      accelerator: s.accelerator,
      registerAccelerator: false,
      click: () => run(id),
    };
  };
  const mac = process.platform === "darwin";
  const template: MenuItemConstructorOptions[] = [
    ...(mac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              ...(checkUpdates ? [{ label: "Check for Updates…", click: checkUpdates }] : []),
              { type: "separator" },
              item("settings", "Settings…"),
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          } satisfies MenuItemConstructorOptions,
        ]
      : []),
    {
      label: "File",
      submenu: [
        item("new-thread"),
        item("open-folder", "Open Folder…"),
        ...(mac
          ? []
          : [item("settings"), { type: "separator" as const }, { role: "quit" as const }]),
        ...(mac ? [{ type: "separator" as const }, item("close", "Close")] : []),
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        item("palette"),
        item("find-file"),
        { type: "separator" },
        item("sidebar"),
        item("workbench"),
        item("terminal"),
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(dev
          ? [
              { type: "separator" as const },
              { role: "reload" as const },
              { role: "toggleDevTools" as const },
            ]
          : []),
      ],
    },
    // Elsewhere the built-in one has its own Ctrl+W, which closes the whole window.
    mac
      ? { role: "windowMenu" }
      : { label: "Window", submenu: [{ role: "minimize" }, { role: "zoom" }] },
    {
      role: "help",
      submenu: [
        item("shortcuts"),
        { label: "Nok on GitHub", click: () => void shell.openExternal(REPO_URL) },
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}
