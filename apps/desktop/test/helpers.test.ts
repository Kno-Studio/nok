import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { menuShortcut, toAccelerator } from "../src/accelerator.ts";
import { editorCommand } from "../src/editor.ts";
import { ExternalUrl, OpenInEditor } from "../src/ipc-schema.ts";
import { mergePath } from "../src/shell-path.ts";
import { isAppUrl, resolveWebFile } from "../src/web-path.ts";

describe("accelerators", () => {
  it("maps registry keys to Electron accelerators", () => {
    expect(toAccelerator(["mod", "k"])).toBe("CmdOrCtrl+K");
    expect(toAccelerator(["mod", "shift", "enter"])).toBe("CmdOrCtrl+Shift+Enter");
    expect(menuShortcut("settings").accelerator).toBe("CmdOrCtrl+,");
  });
});

describe("editorCommand", () => {
  it("opens at a line where the editor supports it", () => {
    expect(editorCommand("vscode", "/src/a.ts", 12).args).toEqual(["-g", "/src/a.ts:12"]);
    expect(editorCommand("zed", "/src/a.ts").args).toEqual(["/src/a.ts"]);
  });
});

describe("ipc schemas", () => {
  it("only takes absolute paths", () => {
    expect(OpenInEditor.safeParse({ path: "src/a.ts" }).success).toBe(false);
    expect(OpenInEditor.parse({ path: "/src/a.ts" }).editor).toBe("system");
  });

  it("only opens web and mail links", () => {
    expect(ExternalUrl.safeParse("https://example.com").success).toBe(true);
    expect(ExternalUrl.safeParse("file:///etc/passwd").success).toBe(false);
    expect(ExternalUrl.safeParse("javascript:alert(1)").success).toBe(false);
  });
});

describe("mergePath", () => {
  it("puts shell entries first without duplicates", () => {
    expect(mergePath("/opt/bin:/usr/bin", "/usr/bin:/bin")).toBe("/opt/bin:/usr/bin:/bin");
    expect(mergePath(undefined, "/usr/bin")).toBe("/usr/bin");
  });
});

describe("web files", () => {
  const dir = mkdtempSync(join(tmpdir(), "nok-web-"));
  writeFileSync(join(dir, "index.html"), "<html></html>");
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "assets", "app.js"), "");

  it("serves files and falls back to index.html", () => {
    expect(resolveWebFile(dir, "nok://app/assets/app.js")).toBe(join(dir, "assets", "app.js"));
    expect(resolveWebFile(dir, "nok://app/threads/1")).toBe(join(dir, "index.html"));
  });

  it("refuses paths outside the build", () => {
    expect(resolveWebFile(dir, "nok://app/%2F..%2F..%2F..%2Fetc%2Fpasswd")).toBeNull();
  });

  it("matches app origins exactly", () => {
    expect(isAppUrl("http://localhost:5173/x", ["http://localhost:5173"])).toBe(true);
    expect(isAppUrl("http://localhost:51730/x", ["http://localhost:5173"])).toBe(false);
    expect(isAppUrl(undefined, ["nok://app"])).toBe(false);
  });
});
