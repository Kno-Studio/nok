// macOS takes an app's name and icon from its bundle, so a dev run would show up as "Electron".
// This keeps a renamed copy of Electron in .native/ and returns its executable.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const NAME = "Nok";

export function devElectron(root) {
  const require = createRequire(join(root, "package.json"));
  const electron = require("electron");
  if (process.platform !== "darwin") return electron;

  const app = join(root, ".native", `${NAME}.app`);
  const executable = join(app, "Contents/MacOS/Electron");
  const icon = join(root, "build/icon.icns");
  const stampFile = join(root, ".native/dev-app.txt");
  const stamp = `${require("electron/package.json").version} ${statSync(icon).size} microphone`;
  if (existsSync(executable) && existsSync(stampFile)) {
    if (readFileSync(stampFile, "utf8") === stamp) return executable;
  }

  const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: ["ignore", "ignore", "inherit"] });
  rmSync(app, { recursive: true, force: true });
  // -c clones on APFS, so the copy takes no real space.
  run("cp", "-cR", join(electron, "../../.."), app);
  copyFileSync(icon, join(app, "Contents/Resources/electron.icns"));
  const plist = join(app, "Contents/Info.plist");
  for (const [key, value] of [
    ["CFBundleName", NAME],
    ["CFBundleDisplayName", NAME],
    [
      "NSMicrophoneUsageDescription",
      "Nok listens while you dictate, and turns it into text on your Mac.",
    ],
    ["CFBundleIdentifier", "app.nok.desktop.dev"],
  ]) {
    run("plutil", "-replace", key, "-string", value, plist);
  }
  run("codesign", "--force", "--sign", "-", app);
  writeFileSync(stampFile, stamp);
  return executable;
}
