import type { BrowserPush, BrowserResult, PermissionMode } from "@nok/contracts";
import { describe, expect, it } from "vitest";
import { createBrowserRelay, NO_BROWSER } from "../../src/browser/relay.ts";
import { browserTools } from "../../src/tools/browser.ts";
import { toolBench } from "../helpers/tool-bench.ts";

/** A desktop app whose browser goes where it's told, except where `redirects` says. */
function setup(
  options: {
    permission?: PermissionMode;
    allow?: boolean;
    redirects?: Record<string, string>;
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
});
