import { describe, expect, it } from "vitest";
import { buildClaudeArgs } from "../../src/adapters/claude/args.ts";
import { claudeStdin } from "../../src/adapters/claude/input.ts";

const read = async () => Buffer.from("png-bytes");

describe("Claude input", () => {
  it("sends a plain prompt as is", async () => {
    expect(await claudeStdin("fix it", [], read)).toBe("fix it");
  });

  it("sends images as content blocks ahead of the text", async () => {
    const line = await claudeStdin(
      "what's wrong here?",
      [{ path: "/a.png", mime: "image/png" }],
      read,
    );
    expect(line.endsWith("\n")).toBe(true);
    expect(JSON.parse(line)).toEqual({
      type: "user",
      message: {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: "image/png", data: "cG5nLWJ5dGVz" },
          },
          { type: "text", text: "what's wrong here?" },
        ],
      },
    });
  });

  it("leaves out an empty text block", async () => {
    const line = await claudeStdin("", [{ path: "/a.png", mime: "image/png" }], read);
    expect(JSON.parse(line).message.content).toHaveLength(1);
  });

  it("reads stream-json input only when asked", () => {
    expect(buildClaudeArgs({ streamInput: true }).join(" ")).toContain(
      "--input-format stream-json",
    );
    expect(buildClaudeArgs()).not.toContain("--input-format");
  });
});
