import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BrowserPush, BrowserResult, BrowserTab, PermissionMode } from "@nok/contracts";
import { afterAll, describe, expect, it } from "vitest";
import { createBrowserRelay, NO_BROWSER } from "../../src/browser/relay.ts";
import { browserTools } from "../../src/tools/browser.ts";
import { toolBench } from "../helpers/tool-bench.ts";

/** A desktop app whose browser goes where it's told, except where `redirects` says. */
function setup(
  options: {
    permission?: PermissionMode;
    allow?: boolean;
    redirects?: Record<string, string>;
    roots?: string[];
    notes?: string[];
    tabs?: BrowserTab[];
  } = {},
) {
  const done: BrowserPush["command"][] = [];
  let url = "about:blank";
  const relay = createBrowserRelay({
    broadcast: ({ requestId, command }) => {
      done.push(command);
      const { action } = command;
      if (action.kind === "open") url = options.redirects?.[action.url] ?? action.url;
      const result: BrowserResult = { url, title: "Shop", text: `page at ${url}` };
      if (action.kind === "tabs") result.tabs = options.tabs;
      if (action.kind === "click") result.notes = options.notes;
      if (action.kind === "screenshot") result.image = { mime: "image/jpeg", data: "aaaa" };
      queueMicrotask(() => {
        relay.accept(requestId);
        relay.finish(requestId, { result });
      });
    },
  });
  return { ...toolBench((scope) => browserTools(relay, scope), options), done };
}

describe("browser tools", () => {
  it("opens and uses a local page without asking", async () => {
    const { call, asked, done } = setup();
    expect((await call("nok_browser_open", { url: "localhost:3000" })).text).toContain(
      "page at http://localhost:3000/",
    );
    await call("nok_browser_click", { ref: 2 });
    expect(asked).toEqual([]);
    expect(done.find((c) => c.action.kind === "click")?.origin).toBe("http://localhost:3000");
  });

  it("does one thing at a time, so each answer is about its own page", async () => {
    const { call } = setup();
    const [cart, shop] = await Promise.all([
      call("nok_browser_open", { url: "localhost:3000" }),
      call("nok_browser_open", { url: "localhost:4000", new_tab: true }),
    ]);
    expect(cart?.text).toContain("page at http://localhost:3000/");
    expect(shop?.text).toContain("page at http://localhost:4000/");
  });

  it("says which screens there are when it gets one it doesn't know", async () => {
    const { text, isError } = await setup().call("nok_browser_screen_size", { width: 390 });
    expect(isError).toBe(true);
    expect(text).toContain("fit, phone, tablet, laptop");
  });

  it("asks once for each other site", async () => {
    const { call, asked } = setup();
    await call("nok_browser_open", { url: "example.com" });
    await call("nok_browser_open", { url: "https://example.com/a" });
    await call("nok_browser_open", { url: "https://other.example" });
    expect(asked.map((r) => r.input)).toEqual([
      { url: "https://example.com/" },
      { url: "https://other.example/" },
    ]);
  });

  it("reads nothing from a site a local page led to until the user agrees", async () => {
    const { call, asked, done } = setup({
      allow: false,
      redirects: { "http://localhost:3000/": "https://example.com/" },
    });
    const { text, isError } = await call("nok_browser_open", { url: "localhost:3000" });
    expect(isError).toBe(true);
    expect(text).toBe("No.");
    expect(asked).toHaveLength(1);
    expect(done.some((c) => c.action.kind === "read")).toBe(false);
  });

  it("looks but doesn't touch in Plan mode", async () => {
    const { call } = setup({ permission: "plan" });
    expect((await call("nok_browser_open", { url: "localhost:3000" })).isError).toBe(false);
    expect((await call("nok_browser_click", { ref: 1 })).text).toMatch(/Plan mode/);
  });

  it("gives a screenshot as an image", async () => {
    const { call } = setup();
    await call("nok_browser_open", { url: "localhost:3000" });
    expect((await call("nok_browser_screenshot")).text).toContain("[image]");
  });

  it("refuses anything that isn't a web page", async () => {
    const { call, done } = setup();
    for (const url of ["file:///etc/passwd", "javascript:alert(1)", "https://a:b@example.com"]) {
      expect((await call("nok_browser_open", { url })).isError).toBe(true);
    }
    expect(done).toEqual([]);
  });

  it("says so when no desktop app answers", async () => {
    const relay = createBrowserRelay({ broadcast: () => {}, acceptMs: 5 });
    const { call } = toolBench((scope) => browserTools(relay, scope));
    expect((await call("nok_browser_read")).text).toBe(NO_BROWSER);
  });

  it("tells the agent what the page asked on the way", async () => {
    const { call } = setup({ notes: ['The page asked: "Delete?" and was told Cancel.'] });
    await call("nok_browser_open", { url: "localhost:3000" });
    expect((await call("nok_browser_click", { ref: 1 })).text).toMatch(/^The page asked/);
  });

  it("uses an embedded site only once the user agrees", async () => {
    const { call, asked, done } = setup();
    await call("nok_browser_open", { url: "localhost:3000" });
    expect(done.at(-1)?.frames).toEqual([]);
    await call("nok_browser_read", { site: "https://pay.example" });
    expect(asked.map((r) => r.input)).toEqual([{ url: "https://pay.example/" }]);
    expect(done.at(-1)?.frames).toEqual(["https://pay.example"]);
  });

  it("lists tabs without saying where the user is on other sites", async () => {
    const tab = (id: string, url: string | null, title: string, current = false) => {
      return { id, url, title, current };
    };
    const { call } = setup({
      tabs: [
        tab("main", "http://localhost:3000/", "Shop", true),
        tab("b", "https://mail.example/inbox", "3 unread"),
        tab("c", null, ""),
      ],
    });
    const { text } = await call("nok_browser_tabs");
    expect(text.split("\n")).toEqual([
      "main (yours): http://localhost:3000/ Shop",
      "b: a site you haven't used yet",
      "c: empty",
    ]);
  });

  it("reads a tab it switches to", async () => {
    const { call, asked, done } = setup();
    await call("nok_browser_open", { url: "localhost:3000" });
    expect((await call("nok_browser_switch_tab", { tab: "main" })).isError).toBe(false);
    expect(asked).toEqual([]);
    expect(done.some((c) => c.action.kind === "switch_tab")).toBe(true);
  });

  it("changes only the part of the look it's asked to", async () => {
    const { call, done } = setup();
    await call("nok_browser_open", { url: "localhost:3000" });
    await call("nok_browser_screen_size", { theme: "dark" });
    const looks = done.flatMap((c) => (c.action.kind === "look" ? c.action.look : []));
    expect(looks).toEqual([{ theme: "dark" }]);
  });

  describe("files", () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "nok-upload-")));
    writeFileSync(join(root, "photo.png"), "x");
    afterAll(() => rmSync(root, { recursive: true, force: true }));

    it("asks each time, even for a local page", async () => {
      const { call, asked, done } = setup({ roots: [root] });
      await call("nok_browser_open", { url: "localhost:3000" });
      await call("nok_browser_upload", { paths: ["photo.png"], ref: 1 });
      await call("nok_browser_upload", { paths: [join(root, "photo.png")] });
      expect(asked).toHaveLength(2);
      const given = done.flatMap((c) => (c.action.kind === "upload" ? c.action.paths : []));
      expect(given).toEqual([join(root, "photo.png"), join(root, "photo.png")]);
    });

    it("gives none from outside the thread's folders", async () => {
      const { call, asked } = setup({ roots: [root] });
      await call("nok_browser_open", { url: "localhost:3000" });
      for (const path of ["/etc/hosts", "../secret"]) {
        expect((await call("nok_browser_upload", { paths: [path], ref: 1 })).isError).toBe(true);
      }
      expect(asked).toEqual([]);
    });
  });
});
