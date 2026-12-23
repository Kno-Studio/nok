import { describe, expect, it } from "vitest";
import { detectAcp } from "../../src/adapters/acp/detect.ts";
import { antigravity } from "../../src/adapters/acp/profiles/antigravity.ts";
import { changedPart, mapTool } from "../../src/adapters/acp/tools.ts";

describe("ACP tools", () => {
  it("keeps only the lines around a change", () => {
    const lines = Array.from({ length: 50 }, (_, i) => `line ${i}`);
    const after = lines.with(25, "changed").join("\n");
    const part = changedPart(lines.join("\n"), after);
    expect(part.before.split("\n")).toEqual(lines.slice(22, 29));
    expect(part.after.split("\n")[3]).toBe("changed");
    expect(changedPart("a\na", "a\na\na")).toEqual({ before: "a\na", after: "a\na\na" });
  });

  it("never passes a command's title off as the command", () => {
    const call = { toolCallId: "1", kind: "execute", title: "pnpm test", rawInput: { cmd: "x" } };
    expect(mapTool(call, antigravity, "/dev/shop-api").name).toBe("pnpm test");
  });
});

describe("detectAcp", () => {
  const detect = (answers: Record<string, string | Error>, listModels = async () => []) =>
    detectAcp({
      profile: antigravity,
      patienceMs: 5,
      listModels,
      exec: async (_, args) => {
        const answer = answers[args.join(" ")];
        if (typeof answer !== "string") throw answer ?? new Error("not found");
        return answer;
      },
    });

  it("offers the install command, then the sign-in one", async () => {
    expect(await detect({})).toMatchObject({ installed: false, fix: antigravity.install });
    expect(await detect({ "--version": "1.6.1\n" })).toMatchObject({
      installed: true,
      version: "1.6.1",
      signedIn: false,
      fix: "agy login",
    });
  });

  it("doesn't wait on a slow model list", async () => {
    const answers = { "--version": "1.6.1", "login --status": "" };
    const status = await detect(answers, () => new Promise(() => {}));
    expect(status).toMatchObject({ signedIn: true, message: null });
    expect(status.models.map((m) => m.id)).toEqual(["default"]);
  });

  it("reads the model list", () => {
    const output = "Fetching available models...\ngemini-helium-low\tGemini Helium (Low)\n";
    expect(antigravity.parseModels(output)).toEqual([
      { id: "gemini-helium-low", label: "Gemini Helium (Low)", description: null, more: false },
    ]);
  });
});
