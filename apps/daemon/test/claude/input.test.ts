import { describe, expect, it } from "vitest";
import { claudeMessage } from "../../src/adapters/claude/input.ts";

const read = async () => Buffer.from("png-bytes");

describe("Claude input", () => {
  it("sends a plain prompt as is", async () => {
    expect(await claudeMessage("fix it", [], read)).toEqual({
      type: "user",
      message: { role: "user", content: "fix it" },
    });
  });

  it("sends images as content blocks ahead of the text", async () => {
    const message = await claudeMessage(
      "what's wrong here?",
      [{ path: "/a.png", mime: "image/png" }],
      read,
    );
    expect(message).toEqual({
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
    const message = await claudeMessage("", [{ path: "/a.png", mime: "image/png" }], read);
    expect(message).toHaveProperty("message.content.length", 1);
  });
});
