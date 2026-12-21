import { describe, expect, it } from "vitest";
import { turnParams } from "../../src/adapters/codex/params.ts";

const repos = [{ name: "shop-web", path: "/r/shop-web" }];

describe("Codex images", () => {
  it("sends images as local files ahead of the text", () => {
    const { input } = turnParams({
      threadId: "t",
      prompt: "match this",
      images: [{ path: "/a.png" }, { path: "/b.jpg" }],
      repos,
    });
    expect(input).toEqual([
      { type: "localImage", path: "/a.png" },
      { type: "localImage", path: "/b.jpg" },
      { type: "text", text: "match this", text_elements: [] },
    ]);
  });

  it("sends no empty text when there are only images", () => {
    const { input } = turnParams({
      threadId: "t",
      prompt: "",
      images: [{ path: "/a.png" }],
      repos,
    });
    expect(input).toEqual([{ type: "localImage", path: "/a.png" }]);
  });
});
