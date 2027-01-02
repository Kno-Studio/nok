// Uses Nok's browser the way an agent does, in Electron itself. Run it with
// `pnpm --filter @nok/desktop test:browser`.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BrowserTabNews } from "@nok/client-runtime";
import type { BrowserAction, BrowserResult } from "@nok/contracts";
import { app, BrowserWindow, dialog, nativeImage, webContents } from "electron";
import { createBrowserHost } from "../../src/browser/host.ts";
import { serveSite } from "./site.ts";

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const temp = mkdtempSync(join(tmpdir(), "nok-browser-"));
app.setPath("userData", join(temp, "electron"));

async function main() {
  const site = await serveSite();
  const origin = new URL(site.url).origin;
  const win = new BrowserWindow({ width: 1000, height: 800, show: false });
  win.showInactive();
  await win.loadURL("data:text/html,<input id=chat autofocus>");
  win.webContents.focus();
  // The boxes Electron opens for a page's questions, until they're closed.
  const boxes = new Set<string>();
  dialog.showMessageBox = ((...args: unknown[]) => {
    const { message, signal } = args.at(-1) as Electron.MessageBoxOptions;
    boxes.add(message);
    signal?.addEventListener("abort", () => boxes.delete(message));
    return new Promise(() => {});
  }) as typeof dialog.showMessageBox;
  const news: BrowserTabNews[] = [];
  const host = createBrowserHost({
    window: () => win,
    appOrigins: ["nok://app"],
    onPage: () => {},
    onTab: (n) => news.push(n),
  });
  let tab = "t1";

  const run = async (action: BrowserAction, frames: string[] = []): Promise<BrowserResult> => {
    const answer = await host.run(tab, { action, origin, frames });
    if ("error" in answer) throw new Error(answer.error);
    return answer.result;
  };
  const read = async () => (await run({ kind: "read" })).text ?? "";
  const numberOf = async (what: string) => {
    const text = await read();
    const line = text.split("\n").find((l) => l.startsWith("[") && l.includes(what));
    assert(line, `No ${what} in:\n${text}`);
    return Number(line.slice(1, line.indexOf("]")));
  };
  const sees = async (what: string) => {
    const text = await read();
    assert(text.includes(what), `No "${what}" in:\n${text}`);
  };
  const click = async (
    what: string,
    more: Partial<Extract<BrowserAction, { kind: "click" }>> = {},
  ) => run({ kind: "click", ref: await numberOf(what), ...more });

  const steps: Record<string, () => Promise<void>> = {
    "a real click, and the keyboard stays with the user": async () => {
      await click('"Buy"');
      await sees("bought, real true");
      // Nothing has it when another app is in front.
      const focused = webContents.getFocusedWebContents();
      assert(!focused || focused === win.webContents, "the page took the keyboard");
    },
    "double and right clicks": async () => {
      await click('"Buy"', { double: true });
      await sees("bought twice");
      await click('"Buy"', { button: "right" });
      await sees("right-clicked");
    },
    "a checkbox hidden behind its label": async () => {
      await click("Gift wrap");
      await sees("gift true");
    },
    "a menu that opens on hover": async () => {
      await run({ kind: "hover", ref: await numberOf("More") });
      await sees("Secret menu");
    },
    "text, in place of what was there, then Enter": async () => {
      await run({ kind: "type", ref: await numberOf("Search"), text: "shoes", submit: true });
      await sees("searched for shoes");
    },
    "a date, a list and an editor": async () => {
      await run({ kind: "type", ref: await numberOf("Day"), text: "2027-01-02", submit: false });
      await run({ kind: "type", ref: await numberOf("Size"), text: "large", submit: false });
      await run({ kind: "type", ref: await numberOf("editor"), text: "after", submit: false });
      const text = await read();
      for (const part of ["2027-01-02", '= "Large"', 'editor "after"'])
        assert(text.includes(part), text);
    },
    "a shortcut": async () => {
      await run({ kind: "press", key: "Mod+k" });
      await sees("shortcut");
    },
    "drag and drop": async () => {
      await run({ kind: "drag", ref: await numberOf('"Card"'), to: await numberOf('"Done"') });
      await sees("dropped card");
    },
    "questions the page asks": async () => {
      assert.match((await click('"Delete"')).notes?.join() ?? "", /Delete it\?.*Cancel/);
      await sees("deleted: false");
      await click('"Delete"', { accept: true });
      await sees("deleted: true");
      assert.match((await click('"Tell"')).notes?.join() ?? "", /The page said: "Hello"/);
      assert.deepEqual([...boxes], [], "a box was left in front of the user");
    },
    "waiting for something": async () => {
      await click('"Load"');
      await run({ kind: "wait", text: "loaded at last", gone: false, seconds: 5 });
      await assert.rejects(
        run({ kind: "wait", text: "never", gone: false, seconds: 1 }),
        /didn't show/,
      );
    },
    "files, in a field or when the page asks": async () => {
      const file = join(temp, "photo.png");
      writeFileSync(file, "x");
      await run({ kind: "upload", ref: await numberOf("Photo"), paths: [file] });
      await sees("file has photo.png");
      assert.match((await click('"Choose a file"')).notes?.join() ?? "", /asks for a file/);
      await run({ kind: "upload", paths: [file] });
      await sees("hidden has photo.png");
    },
    "embedded frames": async () => {
      await sees('"Inline"');
      await click('"Pay"');
      await sees("Paid, real true");
    },
    "says what is in the way": async () => {
      await assert.rejects(click('"Under"'), /covers that: "Cookie notice"/);
    },
    "a sign-in window, which answers the page and closes": async () => {
      assert.match((await click('"Sign in"')).notes?.join() ?? "", /opened a new tab/);
      const opened = news.at(-1);
      assert(opened?.kind === "opened" && opened.opener === "t1" && opened.byAgent);
      tab = opened.tab;
      await sees("Continue as Ada");
      assert.match((await click("Continue as Ada")).notes?.join() ?? "", /closed itself/);
      assert.deepEqual(news.at(-1), { kind: "gone", tab, closed: true });
      tab = "t1";
      await sees("signed in as ada");
    },
    "a link to a new tab": async () => {
      await click("Help");
      const opened = news.at(-1);
      assert(opened?.kind === "opened");
      tab = opened.tab;
      await sees("# Help");
      tab = "t1";
      host.close(opened.tab);
      assert.deepEqual(news.at(-1), { kind: "gone", tab: opened.tab, closed: false });
    },
    "scrolling to the end": async () => {
      await run({ kind: "scroll", to: "bottom" });
      assert.equal((await run({ kind: "state" })).title, "Scrolled");
    },
    "a phone in the dark, drawn smaller in the pane": async () => {
      host.place(tab, { x: 500, y: 50, width: 195, height: 422 });
      await run({ kind: "look", look: { size: "phone", theme: "dark" } });
      await sees("390 wide, dark");
      await click('"Buy"', { double: true });
      const { text = "" } = await run({ kind: "read" });
      assert.equal(text.split("bought twice").length, 3, "the click missed");
      const still = nativeImage.createFromDataURL((await host.still(tab)) ?? "");
      assert.equal((still.getSize().width / still.getSize().height).toFixed(2), "0.46");
      assert(still.getSize().width % 195 === 0, `drawn ${still.getSize().width} wide`);
      const { image } = await run({ kind: "screenshot" });
      const { width } = nativeImage
        .createFromBuffer(Buffer.from(image?.data ?? "", "base64"))
        .getSize();
      assert(width >= 390, `a picture only ${width} wide`);
      host.place(tab, null);
      await run({ kind: "look", look: { size: "fit", theme: "light" } });
      await sees("wide, light");
    },
    "the user points at things": async () => {
      host.place(tab, { x: 300, y: 50, width: 600, height: 700 });
      const contents = webContents.getAllWebContents().find((c) => c.getURL() === site.url);
      assert(contents);
      const at = (selector: string) =>
        contents.executeJavaScript(
          `scrollTo(0, 0); (({x, y, width, height}) => ({x: x + width / 2, y: y + height / 2}))(document.querySelector("${selector}").getBoundingClientRect())`,
        ) as Promise<{ x: number; y: number }>;
      const mouse = (type: string, p: { x: number; y: number }, buttons = 0) =>
        contents.debugger.sendCommand("Input.dispatchMouseEvent", {
          ...{ type, ...p, buttons, clickCount: 1 },
          button: type === "mouseMoved" && !buttons ? "none" : "left",
        });
      const point = async (what: "element" | "area", move: () => Promise<void>) => {
        const answer = host.point(tab, what);
        await pause(300);
        await move();
        return answer;
      };
      const click = (p: { x: number; y: number }) => async () => {
        await mouse("mouseMoved", p);
        await pause(100);
        // These may go unanswered, so nothing waits for them.
        void mouse("mousePressed", p);
        void mouse("mouseReleased", p);
      };
      const before = (await read()).split("bought, real").length;
      const buy = await point("element", click(await at("#buy")));
      assert.equal(buy?.label, "button “Buy”");
      assert.equal(buy?.selector, "#buy");
      assert((buy?.image?.length ?? 0) > 500);
      assert.equal((await read()).split("bought, real").length, before, "it clicked the page");
      const frame = await at("iframe");
      const pay = await point("element", click({ x: frame.x - 130, y: frame.y - 20 }));
      assert.match(pay?.label ?? "", /^button “Pa/);
      const card = await at("#card");
      const area = await point("area", async () => {
        void mouse("mousePressed", { x: card.x - 20, y: card.y - 10 }, 1);
        void mouse("mouseMoved", { x: card.x + 10, y: card.y + 5 }, 1);
        void mouse("mouseMoved", { x: card.x + 20, y: card.y + 10 }, 1);
        void mouse("mouseReleased", { x: card.x + 20, y: card.y + 10 });
      });
      assert.equal(area?.label, "Area in div “Card”");
      const none = host.point(tab, "element");
      await pause(200);
      await host.point(tab, null);
      assert.equal(await none, null);
      host.place(tab, null);
    },
    "what the page logged and asked for": async () => {
      await click("Ping");
      await sees("cart of 3");
      const textOf = async (action: BrowserAction) => (await run(action)).text ?? "";
      assert.match(
        await textOf({ kind: "console", onlyErrors: true }),
        /^warning: careful \(http/m,
      );
      const all = await textOf({ kind: "requests" });
      assert.match(all, /^\[\d+\] GET http:\S+\/ 200 document/m, "the page itself");
      assert.match(all, /token=hidden&page=2 200 fetch \d+ ms/);
      const failed = await textOf({ kind: "requests", failed: true });
      assert.match(failed, /missing 404/);
      assert.match(failed, /failed: net::ERR/);
      assert(!failed.includes("cart"), failed);
      const number = Number(all.match(/\[(\d+)\] GET \S+cart/)?.[1]);
      assert.match(await textOf({ kind: "request", request: number }), /\{"items":3\}$/);
      const contents = webContents.getAllWebContents().find((c) => c.getURL() === site.url);
      assert.equal(contents?.navigationHistory.canGoBack(), false, "a blank page to go back to");
    },
    "a click right after the page scrolls to where a frame was": async () => {
      host.place(tab, { x: 500, y: 50, width: 480, height: 735 });
      for (let times = 1; times <= 4; times++) {
        await run({ kind: "open", url: site.url, newTab: false });
        await click("Ping");
        await run({ kind: "wait", text: "cart of 3", gone: false, seconds: 2 });
      }
    },
    "a picture": async () => {
      const { image } = await run({ kind: "screenshot" });
      assert((image?.data.length ?? 0) > 5000);
    },
  };

  let failed = 0;
  await run({ kind: "open", url: site.url });
  for (const [name, step] of Object.entries(steps)) {
    try {
      await step();
      console.log(`ok    ${name}`);
    } catch (err) {
      failed++;
      console.log(`FAIL  ${name}\n${err instanceof Error ? err.message : err}`);
    }
  }
  host.closeAll();
  site.close();
  return failed;
}

const late = setTimeout(() => {
  console.log("FAIL  took too long");
  app.exit(1);
}, 40_000);

app
  .whenReady()
  .then(main)
  .then(
    (failed) => {
      clearTimeout(late);
      rmSync(temp, { recursive: true, force: true });
      app.exit(failed ? 1 : 0);
    },
    (err) => {
      console.error(err);
      app.exit(1);
    },
  );
