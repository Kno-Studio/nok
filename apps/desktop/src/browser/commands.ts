import {
  type BrowserAction,
  type BrowserCommand,
  type BrowserLook,
  type BrowserResult,
  isLocalUrl,
} from "@nok/contracts";
import { nativeImage } from "electron";
import type { Open } from "./host.ts";
import type { Spot } from "./page-script.ts";

const MAX_WIDTH = 1280;
const LOAD_MS = 15_000;
const SETTLE_MS = 500;
const LOOK_MS = 250;
/** A server that was just started may need a moment. */
const STARTING_MS = 10_000;
/** Further than any page goes. */
const ALL_THE_WAY = 1_000_000;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const atMost = (ms: number, work: Promise<unknown>) => Promise.race([work, wait(ms)]);
const originOf = (url: string) => (URL.canParse(url) ? new URL(url).origin : "");

async function loaded({ view }: Open) {
  const until = Date.now() + LOAD_MS;
  while (view.webContents.isLoadingMainFrame() && Date.now() < until) await wait(100);
}

async function screenshot({ devtools }: Open) {
  const shot = devtools.send<{ data: string }>("Page.captureScreenshot", {
    format: "jpeg",
    quality: 90,
  });
  const late = wait(LOAD_MS).then(() => {
    throw new Error("The page couldn't be drawn.");
  });
  const { data } = await Promise.race([shot, late]);
  const full = nativeImage.createFromBuffer(Buffer.from(data, "base64"));
  const image = full.getSize().width > MAX_WIDTH ? full.resize({ width: MAX_WIDTH }) : full;
  return { mime: "image/jpeg", data: image.toJPEG(75).toString("base64") };
}

async function open(tab: Open, url: string, load: (url: string) => Promise<void>) {
  const until = Date.now() + STARTING_MS;
  await atMost(LOAD_MS, load(url));
  while (isLocalUrl(url) && /REFUSED/.test(tab.error ?? "") && Date.now() < until) {
    await wait(SETTLE_MS);
    await atMost(LOAD_MS, load(url));
  }
  if (tab.error) throw new Error(`${url} didn't load: ${tab.error}`);
}

/** The user's own mouse may have closed the menu that the agent's opened. */
async function pointAgain({ input, pointing }: Open) {
  if (!pointing) return;
  await input.move(pointing);
  await wait(LOOK_MS);
}

/** The ones that use the page, as a person would. */
type Act = Exclude<
  BrowserAction,
  {
    kind:
      | "state"
      | "open"
      | "read"
      | "look"
      | "console"
      | "requests"
      | "request"
      | "screenshot"
      | "tabs"
      | "switch_tab"
      | "close_tab";
  }
>;

async function act(tab: Open, action: Act, command: BrowserCommand) {
  const { reader, input, devtools } = tab;
  const spot = (ref: number, scroll = true) => reader.spotOf(ref, command, { scroll });
  const seen = async (ref: number, scroll = true): Promise<Spot> => {
    const at = await spot(ref, scroll);
    if (!at) throw new Error(`[${ref}] takes no room on the page.`);
    return at;
  };
  const middle = async () => {
    const { width, height } = await reader.size(command);
    return { x: width / 2, y: height / 2 };
  };

  switch (action.kind) {
    case "click": {
      const at = await reader.spotOf(action.ref, command, { orClick: true });
      if (!at) return;
      await input.move(at);
      // Leaving a menu may close it and move the rest. What the mouse opens over it is fine.
      const now = (await spot(action.ref, false).catch(() => null)) ?? at;
      return input.click(now, { right: action.button === "right", double: action.double });
    }
    case "hover":
      tab.pointing = await seen(action.ref);
      await input.move(tab.pointing);
      return;
    case "type": {
      if ((await reader.fill(action.ref, action.text, command)) === "type")
        await input.write(action.text);
      if (action.submit) await input.press("Enter");
      return;
    }
    case "press":
      if (action.ref) await reader.focus(action.ref, command);
      return input.press(action.key);
    case "scroll": {
      const at = action.ref ? await seen(action.ref) : await middle();
      const { height } = await reader.size(command);
      const far = { up: -0.8 * height, down: 0.8 * height, top: -ALL_THE_WAY, bottom: ALL_THE_WAY };
      await input.scroll(at, far[action.to]);
      return;
    }
    case "drag": {
      await seen(action.ref);
      const to = await seen(action.to);
      // Going to the second may have moved the first.
      return input.drag(await seen(action.ref, false), to);
    }
    case "wait": {
      const until = Date.now() + action.seconds * 1000;
      while ((await reader.has(action.text, command).catch(() => action.gone)) === action.gone) {
        if (Date.now() > until) {
          const what = action.gone ? "was still there" : "didn't show up";
          throw new Error(`"${action.text}" ${what} after ${action.seconds} seconds.`);
        }
        await wait(LOOK_MS);
      }
      return;
    }
    case "upload": {
      const target = action.ref ? await reader.handle(action.ref, command) : tab.chooser;
      if (!target) throw new Error("The page isn't asking for a file. Give the field's number.");
      tab.chooser = null;
      const { session, ...node } = target;
      await devtools.send("DOM.setFileInputFiles", { files: action.paths, ...node }, session);
    }
  }
}

export async function runCommand(
  tab: Open,
  command: BrowserCommand,
  load: (url: string) => Promise<void>,
  show: (look: Partial<BrowserLook>) => Promise<void>,
): Promise<BrowserResult> {
  const { action, origin } = command;
  const page = tab.view.webContents;
  const where = (): BrowserResult => ({
    url: page.getURL(),
    title: page.getTitle(),
    ...(tab.notes.length > 0 && { notes: tab.notes }),
  });

  if (action.kind === "state") return where();
  if (action.kind === "open") {
    await open(tab, action.url, load);
    // Most apps draw themselves after the page has loaded.
    await wait(SETTLE_MS);
    return where();
  }
  // The app itself has the tabs, and answers these.
  if (action.kind === "tabs" || action.kind === "switch_tab" || action.kind === "close_tab") {
    throw new Error("That isn't something a page can do.");
  }
  if (!origin || originOf(page.getURL()) !== origin) {
    throw new Error("The page moved to another site.");
  }
  if (action.kind === "read") {
    await loaded(tab);
    await pointAgain(tab);
    const text = await tab.reader.read(command);
    const errors = tab.journal.errors().slice(-20);
    const problems = errors.length ? `\n\nErrors in the console:\n${errors.join("\n")}` : "";
    return { ...where(), text: text + problems };
  }
  if (action.kind === "console") {
    return { ...where(), text: tab.journal.console(action.onlyErrors) };
  }
  if (action.kind === "requests") return { ...where(), text: tab.journal.requests(action) };
  if (action.kind === "request") {
    const { frames } = command;
    const may = (site: string) => site === origin || frames === "all" || frames.includes(site);
    return { ...where(), text: await tab.journal.request(action.request, may) };
  }
  if (action.kind === "look") {
    await show(action.look);
    await wait(SETTLE_MS);
    return where();
  }
  if (action.kind === "screenshot") {
    if (action.ref) await tab.reader.spotOf(action.ref, command);
    else await pointAgain(tab);
    await wait(SETTLE_MS / 2);
    const image = await screenshot(tab);
    if (originOf(page.getURL()) !== origin) throw new Error("The page moved to another site.");
    return { ...where(), image };
  }
  await pointAgain(tab);
  tab.pointing = null;
  await act(tab, action, command);
  if (action.kind !== "wait") await wait(SETTLE_MS);
  await loaded(tab);
  return where();
}
