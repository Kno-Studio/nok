// Starts the built Mac app the way a new user would, with a fake agent and temporary data:
// skips the welcome, adds a folder, sends one message, waits for the reply, then quits.
// Usage: pnpm --filter @nok/desktop pack:mac && pnpm --filter @nok/desktop smoke
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const release = join(root, "release", process.arch === "arm64" ? "mac-arm64" : "mac");
const binary = join(release, "Nok.app/Contents/MacOS/Nok");
if (!existsSync(binary)) throw new Error("No built app. Run `pnpm pack:mac` first.");

const temp = mkdtempSync(join(tmpdir(), "nok-smoke-"));
const userData = join(temp, "electron");
const repo = join(temp, "shop-api");
mkdirSync(repo);
execFileSync("git", ["init", "--quiet", repo]);

const env = {
  HOME: temp,
  TMPDIR: process.env.TMPDIR,
  SHELL: "/bin/zsh",
  // The fake agent runs on Node.
  PATH: `${dirname(process.execPath)}:/usr/bin:/bin`,
  NOK_HOME: join(temp, "nok"),
  NOK_CLAUDE_COMMAND: join(root, "../daemon/scripts/fake-claude"),
  NOK_CODEX_COMMAND: join(temp, "no-codex"),
};
const app = spawn(
  binary,
  [`--user-data-dir=${userData}`, "--remote-debugging-port=0", "--use-mock-keychain"],
  { env, stdio: ["ignore", "inherit", "inherit"] },
);
const exited = new Promise((resolve) =>
  app.once("exit", (code, signal) => resolve(code ?? signal)),
);

/** Asks until there's an answer. */
async function until(what, ask, ms = 30_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (app.exitCode !== null) throw new Error(`Nok quit while waiting for ${what}.`);
    const answer = await ask();
    if (answer) return answer;
    await sleep(100);
  }
  throw new Error(`Gave up waiting for ${what}.`);
}

async function openPage() {
  const portFile = join(userData, "DevToolsActivePort");
  const port = await until(
    "Nok to start",
    () => existsSync(portFile) && readFileSync(portFile, "utf8").split("\n")[0],
  );
  const target = await until("its window", async () => {
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
    return targets.find((t) => t.type === "page" && t.url.startsWith("nok://"));
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const { id, result } = JSON.parse(data);
    waiting.get(id)?.(result);
    waiting.delete(id);
  };
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error("Couldn't connect to Nok's window."));
  });
  let count = 0;
  return (method, params = {}) =>
    new Promise((resolve) => {
      waiting.set(++count, resolve);
      socket.send(JSON.stringify({ id: count, method, params }));
    });
}

let page;
const run = async (expression) =>
  (await page("Runtime.evaluate", { expression, returnByValue: true }))?.result?.value;
const click = (label) =>
  until(`the ${label} button`, () =>
    run(`(() => {
      const button = [...document.querySelectorAll("button:enabled")]
        .find((b) => b.textContent.trim() === ${JSON.stringify(label)});
      button?.click();
      return Boolean(button);
    })()`),
  );
const type = async (placeholder, text) => {
  await until(`the "${placeholder}" box`, () =>
    run(`(() => {
      const box = document.querySelector('[placeholder^="${placeholder}"]');
      box?.focus();
      return box !== null && document.activeElement === box;
    })()`),
  );
  await page("Input.insertText", { text });
};
const press = async (key) => {
  const keys = { key, code: key, windowsVirtualKeyCode: 13, text: "\r" };
  await page("Input.dispatchKeyEvent", { type: "keyDown", ...keys });
  await page("Input.dispatchKeyEvent", { type: "keyUp", ...keys });
};
const sees = (text) =>
  until(`"${text}"`, () => run(`document.body.innerText.includes(${JSON.stringify(text)})`));

try {
  page = await openPage();
  await sees("Claude Code");
  await click("Skip");
  await click("New space");
  await type("Paste a path", repo);
  await click("Add");
  await click("Create space");
  await type("Describe a task", "Say hello");
  await press("Enter");
  await sees("Hello from the fake agent.");

  app.kill("SIGTERM");
  const code = await Promise.race([exited, sleep(10_000, "nothing after 10 seconds")]);
  if (code !== 0) throw new Error(`Nok didn't quit cleanly: ${code}`);
  console.log("Nok started, answered a message and quit.");
} catch (err) {
  if (page && app.exitCode === null) {
    console.error(await run("document.body.innerText"));
    const { data } = await page("Page.captureScreenshot");
    const picture = join(process.env.RUNNER_TEMP ?? tmpdir(), "nok-smoke.png");
    writeFileSync(picture, Buffer.from(data, "base64"));
    console.error(`Screenshot: ${picture}`);
  }
  throw err;
} finally {
  if (app.exitCode === null && app.signalCode === null) app.kill("SIGKILL");
  await exited;
  rmSync(temp, { recursive: true, force: true });
}
