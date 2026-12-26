import { join, sep } from "node:path";
import { DATA_DIR_NAME } from "@nok/contracts";
import { app } from "electron";

export const APP_SCHEME = "nok";
export const APP_ORIGIN = `${APP_SCHEME}://app`;

/** Everything the bundle needs sits next to it in dist/; binaries are unpacked from the asar. */
export function bundlePaths(distDir: string) {
  const unpacked = distDir
    .replace(`app.asar${sep}`, `app.asar.unpacked${sep}`)
    .replace(/app\.asar$/, "app.asar.unpacked");
  return {
    preload: join(distDir, "preload.cjs"),
    launch: join(distDir, "launch.html"),
    web: join(distDir, "web"),
    migrations: join(distDir, "drizzle"),
    sqlite: join(unpacked, "native", "better_sqlite3.node"),
    fingers: join(unpacked, "native", "fingers.node"),
    speech: join(unpacked, "native", "nok-speech"),
    ripgrep: join(unpacked, "bin", process.platform === "win32" ? "rg.exe" : "rg"),
  };
}

export const nokDir = () => process.env.NOK_HOME || join(app.getPath("home"), DATA_DIR_NAME);
