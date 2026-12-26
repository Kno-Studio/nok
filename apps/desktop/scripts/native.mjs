// Rebuilds native modules for Electron's ABI in a private copy (.native/), so the daemon's
// own copies keep working under plain Node for tests. Both are Node-API with prebuilds today,
// so the rebuild mostly confirms them; a module without a prebuild gets compiled here.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { rebuild } from "@electron/rebuild";

export const NATIVE_MODULES = ["better-sqlite3", "node-pty"];

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, ".native");
const require = createRequire(join(root, "package.json"));
const daemonRequire = createRequire(join(root, "../daemon/package.json"));
const electronVersion = require("electron/package.json").version;
const stampPath = join(out, "stamp.json");
const fingers = join(root, "src/native/fingers.m");
const speech = join(root, "src/native/speech.swift");
const hash = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const stamp = JSON.stringify({
  electronVersion,
  modules: NATIVE_MODULES,
  arch: process.arch,
  fingers: hash(fingers),
  speech: hash(speech),
});

if (existsSync(stampPath) && readFileSync(stampPath, "utf8") === stamp) {
  console.log("Native modules already built for Electron", electronVersion);
  process.exit(0);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "node_modules"), { recursive: true });
const dependencies = {};
const copy = (from, name) => {
  cpSync(from, join(out, "node_modules", name), {
    recursive: true,
    dereference: true,
    filter: (src) => !src.includes(`${name}/build`) && !src.endsWith("/node_modules"),
  });
};
for (const name of NATIVE_MODULES) {
  const pkgJson = daemonRequire.resolve(`${name}/package.json`);
  const pkg = JSON.parse(readFileSync(pkgJson, "utf8"));
  dependencies[name] = pkg.version;
  copy(dirname(pkgJson), name);
  // Build-time deps such as node-addon-api, in case a module has to compile.
  const own = createRequire(pkgJson);
  for (const dep of Object.keys(pkg.dependencies ?? {})) {
    if (!existsSync(join(out, "node_modules", dep))) {
      copy(dirname(own.resolve(`${dep}/package.json`)), dep);
    }
  }
}
writeFileSync(
  join(out, "package.json"),
  JSON.stringify({ name: "nok-native", private: true, dependencies }),
);
console.log(`Rebuilding ${NATIVE_MODULES.join(", ")} for Electron ${electronVersion}…`);
await rebuild({ buildPath: out, electronVersion, onlyModules: NATIVE_MODULES, force: true });
// pnpm can drop node-pty's spawn-helper execute bit; without it every terminal fails.
for (const dir of ["build/Release", `prebuilds/${process.platform}-${process.arch}`]) {
  const path = join(out, "node_modules/node-pty", dir);
  if (existsSync(path) && readdirSync(path).includes("spawn-helper")) {
    chmodSync(join(path, "spawn-helper"), 0o755);
  }
}
if (process.platform === "darwin") {
  const headers = require("node-api-headers").include_dir;
  const flags = ["-O2", "-fobjc-arc", "-bundle", "-undefined", "dynamic_lookup"];
  const args = [...flags, "-framework", "AppKit", `-I${headers}`, "-o", join(out, "fingers.node")];
  const built = spawnSync("clang", [...args, fingers], { stdio: "inherit" });
  // The app works without it: swipes then guess when fingers lift.
  if (built.status !== 0) console.warn("No fingers addon; it needs Xcode's command line tools.");

  // Older versions of macOS don't have this speech engine, so the app never starts it there.
  const target = `${process.arch === "arm64" ? "arm64" : "x86_64"}-apple-macos26.0`;
  const swift = ["swiftc", "-O", "-parse-as-library", "-target", target];
  const spoken = spawnSync("xcrun", [...swift, "-o", join(out, "nok-speech"), speech], {
    stdio: "inherit",
  });
  if (spoken.status !== 0) console.warn("No dictation; it needs the macOS 26 SDK.");
}
writeFileSync(stampPath, stamp);
