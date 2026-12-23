import { type BrowserCommand, type BrowserResult, isLocalUrl } from "@nok/contracts";
import { nativeImage, type WebContents } from "electron";
import type { Open } from "./host.ts";
import { type PageTask, pageScript } from "./page-script.ts";

/** Any number but 0, which is the page's own world. */
const WORLD = 1_337;
const MAX_TEXT = 20_000;
const MAX_WIDTH = 1280;
const LOAD_MS = 15_000;
const SETTLE_MS = 500;
/** A server that was just started may need a moment. */
const STARTING_MS = 10_000;

/** What a command needs from the window its page is in. */
export interface PageHost {
  load: (url: string) => Promise<void>;
  /** Runs something while the page draws, on the screen or not. */
  drawn: <T>(work: () => Promise<T>) => Promise<T>;
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const atMost = (ms: number, work: Promise<unknown>) => Promise.race([work, wait(ms)]);

async function loaded(page: WebContents) {
  const until = Date.now() + LOAD_MS;
  while (page.isLoadingMainFrame() && Date.now() < until) await wait(100);
}

/** Its errors come back as values: Electron replaces the message of one thrown in the page. */
async function inPage(page: WebContents, task: PageTask, origin: string): Promise<string> {
  const code = `(() => { try { return { ok: (${pageScript})(${JSON.stringify(task)}, ${JSON.stringify(origin)}) }; } catch (e) { return { failed: e.message }; } })()`;
  const answer = (await page.executeJavaScriptInIsolatedWorld(WORLD, [{ code }], true)) as {
    ok?: string;
    failed?: string;
  };
  if (answer.failed !== undefined) throw new Error(answer.failed);
  return answer.ok ?? "";
}

const originOf = (url: string) => (URL.canParse(url) ? new URL(url).origin : "");

/** Drawn by Chromium's own capture: Electron's fails for a page that was never on the screen. */
async function screenshot(page: WebContents) {
  const cdp = page.debugger;
  if (!cdp.isAttached()) cdp.attach("1.3");
  try {
    const shot = cdp.sendCommand("Page.captureScreenshot", { format: "jpeg", quality: 90 });
    const { data } = await Promise.race([
      shot as Promise<{ data: string }>,
      wait(LOAD_MS).then(() => {
        throw new Error("The page couldn't be drawn.");
      }),
    ]);
    const full = nativeImage.createFromBuffer(Buffer.from(data, "base64"));
    const image = full.getSize().width > MAX_WIDTH ? full.resize({ width: MAX_WIDTH }) : full;
    return { mime: "image/jpeg", data: image.toJPEG(75).toString("base64") };
  } finally {
    cdp.detach();
  }
}

export async function runCommand(
  open: Open,
  { action, origin }: BrowserCommand,
  { load, drawn }: PageHost,
): Promise<BrowserResult> {
  const page = open.view.webContents;
  const where = () => ({ url: page.getURL(), title: page.getTitle() });

  if (action.kind === "state") return where();
  if (action.kind === "open") {
    const until = Date.now() + STARTING_MS;
    await atMost(LOAD_MS, load(action.url));
    while (isLocalUrl(action.url) && /REFUSED/.test(open.error ?? "") && Date.now() < until) {
      await wait(SETTLE_MS);
      await atMost(LOAD_MS, load(action.url));
    }
    if (open.error) throw new Error(`${action.url} didn't load: ${open.error}`);
    // Most apps draw themselves after the page has loaded.
    await wait(SETTLE_MS);
    return where();
  }

  const site = origin ?? "";
  if (originOf(page.getURL()) !== site) throw new Error("The page moved to another site.");
  if (action.kind === "read") {
    await loaded(page);
    const text = await inPage(page, { kind: "read", max: MAX_TEXT }, site);
    const problems = open.problems.length
      ? `\n\nErrors in the console:\n${open.problems.join("\n")}`
      : "";
    return { ...where(), text: text + problems };
  }
  if (action.kind === "screenshot") {
    if (action.ref) await inPage(page, { kind: "show", ref: action.ref }, site);
    await wait(SETTLE_MS / 2);
    const image = await drawn(() => screenshot(page));
    if (originOf(page.getURL()) !== site) throw new Error("The page moved to another site.");
    return { ...where(), image };
  }
  await inPage(page, action, site);
  await wait(SETTLE_MS);
  await loaded(page);
  return where();
}
