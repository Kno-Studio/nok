import { describe, expect, it } from "vitest";
import { formatDebugInfo } from "./debug-info";

describe("formatDebugInfo", () => {
  it("lists versions and agent status only", () => {
    const text = formatDebugInfo({
      app: { version: "0.2.0", electron: "45.8.2", platform: "darwin" },
      browser: "unused",
      daemon: { version: "0.0.0", protocol: 5 },
      connection: "connected",
      agent: {
        installed: true,
        version: "2.1.0",
        signedIn: true,
        message: "Claude isn't logged in. Run claude login in /Users/someone/shop-api",
        models: [],
        plan: "Max",
      },
    });
    expect(text).toContain("App: desktop 0.2.0 (Electron 45.8.2, darwin)");
    expect(text).toContain("Daemon: 0.0.0, protocol 5");
    expect(text).toContain("Claude Code: 2.1.0, installed yes, signed in yes");
    expect(text).not.toContain("/Users");
  });
});
