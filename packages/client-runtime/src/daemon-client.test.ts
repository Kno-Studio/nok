import { describe, expect, it } from "vitest";
import { withToken } from "./daemon-client.ts";

describe("withToken", () => {
  it("adds the token as a query parameter", () => {
    expect(withToken("ws://127.0.0.1:4317", "abc")).toBe("ws://127.0.0.1:4317/?token=abc");
  });

  it("leaves the url alone without a token", () => {
    expect(withToken("ws://127.0.0.1:4317", undefined)).toBe("ws://127.0.0.1:4317");
  });
});
