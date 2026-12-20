// Dev loop: rebuild natives if needed, bundle main and preload, start (or reuse) the web Vite
// server, then run Electron against it. Restart this script after changing desktop code.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DEV_URL = process.env.NOK_DEV_URL ?? "http://localhost:5173";

const step = (args) => {
  const r = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
step(["scripts/native.mjs"]);
step(["scripts/build.mjs", "--no-web"]);

const up = () =>
  fetch(DEV_URL).then(
    (r) => r.ok,
    () => false,
  );
let vite;
if (!(await up())) {
  const port = new URL(DEV_URL).port || "5173";
  vite = spawn("pnpm", ["--filter", "@nok/web", "exec", "vite", "--port", port], {
    cwd: root,
    stdio: "inherit",
  });
  for (let i = 0; i < 100 && !(await up()); i++) await new Promise((r) => setTimeout(r, 200));
}

const electron = createRequire(join(root, "package.json"))("electron");
const app = spawn(electron, ["."], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NOK_DEV_URL: DEV_URL },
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
