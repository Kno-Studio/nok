// Bundles test/electron/browser.ts and runs it in Electron.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = mkdtempSync(join(tmpdir(), "nok-browser-test-"));
const outfile = join(out, "main.cjs");
await build({
  entryPoints: [join(root, "test/electron/browser.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "cjs",
  external: ["electron"],
  logLevel: "warning",
});
const electron = createRequire(import.meta.url)("electron");
const { status } = spawnSync(electron, [outfile], {
  stdio: "inherit",
  timeout: 75_000,
  killSignal: "SIGKILL",
});
rmSync(out, { recursive: true, force: true });
process.exit(status ?? 1);
