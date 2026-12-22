// Dev loop: rebuild natives if needed, bundle main and preload, then run Electron against the web
// Vite server. Under `pnpm dev` the web server and daemon are already starting, so it waits for
// them; run alone, it starts the web server and the app runs its own daemon. Restart this script
// after changing desktop code.
import { spawn, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { devElectron } from "./dev-app.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DEV_URL = process.env.NOK_DEV_URL ?? `http://localhost:${process.env.NOK_WEB_PORT ?? "5173"}`;
const DAEMON_URL = process.env.NOK_DEV_DAEMON_URL;

const step = (args) => {
  const r = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
step(["scripts/native.mjs"]);
step(["scripts/build.mjs", "--no-web"]);

const answers = (url) =>
  fetch(url).then(
    () => true,
    () => false,
  );
const waitFor = async (url) => {
  for (let i = 0; i < 100; i++) {
    if (await answers(url)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  console.error(`Nothing is running at ${url}, so the desktop app can't start.`);
  vite?.kill();
  process.exit(1);
};

let vite;
if (!DAEMON_URL && !(await answers(DEV_URL))) {
  const port = new URL(DEV_URL).port || "5173";
  vite = spawn("pnpm", ["--filter", "@nok/web", "exec", "vite", "--port", port], {
    cwd: root,
    stdio: "inherit",
  });
}
await waitFor(DEV_URL);
if (DAEMON_URL) await waitFor(DAEMON_URL.replace(/^ws/, "http"));

const app = spawn(devElectron(root), ["."], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NOK_DEV_URL: DEV_URL, NOK_TOKEN: process.env.NOK_TOKEN ?? "nok-dev" },
});
const stop = () => {
  vite?.kill();
  app.kill();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
app.on("exit", (code) => {
  vite?.kill();
  process.exit(code ?? 0);
});
