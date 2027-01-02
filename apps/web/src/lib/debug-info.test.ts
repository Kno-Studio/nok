import { describe, expect, it } from "vitest";
import { formatDebugInfo } from "./debug-info";

describe("formatDebugInfo", () => {
  it("lists versions and agent status only", () => {
    const text = formatDebugInfo({
      app: { version: "0.2.0", electron: "45.8.2", platform: "darwin" },
      browser: "unused",
      daemon: { version: "0.0.0", protocol: 5 },
      connection: "connected",
      agents: {
        claude: {
          installed: true,
          version: "2.1.0",
          signedIn: true,
          message: "Claude isn't logged in. Run claude login in /Users/someone/shop-api",
          fix: null,
          update: null,
          models: [],
          plan: "Max",
          reportsLimits: true,
        },
        codex: {
          installed: false,
          version: null,
          signedIn: false,
          message: "Codex isn't installed.",
          fix: null,
          update: null,
          models: [],
          plan: null,
          reportsLimits: true,
        },
      },
    });
    expect(text).toContain("App: desktop 0.2.0 (Electron 45.8.2, darwin)");
    expect(text).toContain("Daemon: 0.0.0, protocol 5");
    expect(text).toContain("Claude Code: 2.1.0, installed yes, signed in yes");
    expect(text).toContain("Codex: not installed, installed no, signed in no");
    expect(text).not.toContain("/Users");
  });

  it("keeps only the number from a version, whatever else a command printed", () => {
    const text = formatDebugInfo({
      app: null,
      browser: "Safari",
      daemon: null,
      connection: "connected",
      agents: {
        claude: {
          installed: true,
          version: "/Users/someone/bin/claude 2.1.0-beta.1 token=abc",
          signedIn: true,
          message: null,
          fix: null,
          update: null,
          models: [],
          plan: null,
          reportsLimits: true,
        },
      },
    });
    expect(text).toContain("Claude Code: 2.1.0-beta.1, installed yes");
    expect(text).not.toMatch(/someone|abc/);
  });
});
