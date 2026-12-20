// Rebuilds native modules for Electron's ABI in a private copy (.native/), so the daemon's
// own copies keep working under plain Node for tests. Add node-pty here when it lands.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { rebuild } from "@electron/rebuild";

export const NATIVE_MODULES = ["better-sqlite3"];

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, ".native");
const require = createRequire(join(root, "package.json"));
const daemonRequire = createRequire(join(root, "../daemon/package.json"));
const electronVersion = require("electron/package.json").version;
const stampPath = join(out, "stamp.json");
const stamp = JSON.stringify({ electronVersion, modules: NATIVE_MODULES, arch: process.arch });

if (existsSync(stampPath) && readFileSync(stampPath, "utf8") === stamp) {
  console.log("Native modules already built for Electron", electronVersion);
  process.exit(0);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "node_modules"), { recursive: true });
const dependencies = {};
for (const name of NATIVE_MODULES) {
  const pkgJson = daemonRequire.resolve(`${name}/package.json`);
  const { version } = JSON.parse(readFileSync(pkgJson, "utf8"));
  dependencies[name] = version;
  cpSync(dirname(pkgJson), join(out, "node_modules", name), {
    recursive: true,
    dereference: true,
    filter: (src) => !src.includes(`${name}/build`) && !src.endsWith("/node_modules"),
  });
}
writeFileSync(
  join(out, "package.json"),
  JSON.stringify({ name: "nok-native", private: true, dependencies }),
);
console.log(`Rebuilding ${NATIVE_MODULES.join(", ")} for Electron ${electronVersion}…`);
await rebuild({ buildPath: out, electronVersion, onlyModules: NATIVE_MODULES, force: true });
writeFileSync(stampPath, stamp);
