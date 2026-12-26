// Bundles the Electron main (with the daemon inside) and the preload, and lays out dist/ with
// everything they load at runtime: migrations, native addons, ripgrep and the web build.
import { chmodSync, cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const daemonDir = join(root, "../daemon");
const webDist = join(root, "../web/dist");
const needWeb = !process.argv.includes("--no-web");

// ESM output still meets CommonJS dependencies that call require or read __dirname.
const banner = [
  'import { createRequire as __nokRequire } from "node:module";',
  'import { fileURLToPath as __nokPath } from "node:url";',
  'import { dirname as __nokDir } from "node:path";',
  "const require = __nokRequire(import.meta.url);",
  "const __filename = __nokPath(import.meta.url);",
  "const __dirname = __nokDir(__filename);",
].join("\n");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const common = {
  bundle: true,
  platform: "node",
  target: "node22",
  sourcemap: true,
  logLevel: "warning",
};
await build({
  ...common,
  entryPoints: { main: join(root, "src/main.ts") },
  outdir: dist,
  format: "esm",
  outExtension: { ".js": ".mjs" },
  banner: { js: banner },
  // node-pty finds its addon and spawn-helper next to its own files, so it ships as a module.
  external: ["electron", "bufferutil", "utf-8-validate", "node-pty"],
  alias: { "@vscode/ripgrep": join(root, "src/stubs/ripgrep.ts") },
});
await build({
  ...common,
  entryPoints: { preload: join(root, "src/preload.ts") },
  outdir: dist,
  format: "cjs",
  outExtension: { ".js": ".cjs" },
  external: ["electron"],
});

await build({
  ...common,
  platform: "browser",
  target: "chrome140",
  entryPoints: { launch: join(root, "src/launch/page.ts") },
  outdir: dist,
  format: "iife",
});
cpSync(join(root, "src/launch/launch.html"), join(dist, "launch.html"));

cpSync(join(daemonDir, "drizzle"), join(dist, "drizzle"), { recursive: true });

// better-sqlite3 13 is Node-API and ships prebuilds that load in Electron as they are; a
// from-source rebuild, when there is one, wins.
const sqliteDir = join(root, ".native/node_modules/better-sqlite3");
const addon = [
  join(sqliteDir, "build/Release/better_sqlite3.node"),
  join(sqliteDir, `prebuilds/${process.platform}-${process.arch}.node`),
].find((p) => existsSync(p));
if (!addon) throw new Error("No better-sqlite3 addon. Run scripts/native.mjs first.");
mkdirSync(join(dist, "native"));
cpSync(addon, join(dist, "native/better_sqlite3.node"));

const fingers = join(root, ".native/fingers.node");
if (existsSync(fingers)) cpSync(fingers, join(dist, "native/fingers.node"));

const speech = join(root, ".native/nok-speech");
if (existsSync(speech)) cpSync(speech, join(dist, "native/nok-speech"));

const pty = join(root, ".native/node_modules/node-pty");
const ptyOut = join(dist, "node_modules/node-pty");
const ptyBuilt = existsSync(join(pty, "build/Release/pty.node"));
for (const part of [
  "package.json",
  "lib",
  ptyBuilt ? "build/Release" : `prebuilds/${process.platform}-${process.arch}`,
]) {
  cpSync(join(pty, part), join(ptyOut, part), {
    recursive: true,
    filter: (src) => !/\.(map|ts)$|\.test\.js$|obj\.target|\.deps|node-addon-api/.test(src),
  });
}

const daemonRequire = createRequire(join(daemonDir, "package.json"));
const { rgPath } = await import(pathToFileURL(daemonRequire.resolve("@vscode/ripgrep")).href);
mkdirSync(join(dist, "bin"));
const rg = join(dist, "bin", process.platform === "win32" ? "rg.exe" : "rg");
cpSync(rgPath, rg);
chmodSync(rg, 0o755);

if (needWeb) {
  if (!existsSync(join(webDist, "index.html"))) {
    throw new Error("No web build. Run `pnpm --filter @nok/web build` first.");
  }
  cpSync(webDist, join(dist, "web"), { recursive: true });
}
console.log("Built dist/");
