import { existsSync } from "node:fs";
import { createRequire } from "node:module";

/** Calls back when fingers start or stop scrolling. Without the addon it never does. */
export function watchFingers(addon: string, listener: (down: boolean) => void): void {
  if (process.platform !== "darwin" || !existsSync(addon)) return;
  const native = createRequire(import.meta.url)(addon) as {
    watch(listener: (down: boolean) => void): void;
  };
  native.watch(listener);
}
