import { describe, expect, it } from "vitest";
import { feedbackUrl, MAX_URL } from "./feedback";

const DEBUG = "Nok debug info\nApp: desktop 0.2.7";

describe("feedbackUrl", () => {
  it("opens an issue with exactly what was shown", () => {
    const url = new URL(feedbackUrl("The sidebar jumps\nwhen I swipe & scroll", DEBUG) as string);
    expect(url.origin + url.pathname).toBe("https://github.com/Kno-Studio/nok/issues/new");
    expect([...url.searchParams.keys()]).toEqual(["title", "body"]);
    expect(url.searchParams.get("title")).toBe("The sidebar jumps");
    expect(url.searchParams.get("body")).toBe(
      `The sidebar jumps\nwhen I swipe & scroll\n\n\`\`\`\n${DEBUG}\n\`\`\``,
    );
  });

  it("leaves the debug info out when it's turned off", () => {
    const url = new URL(feedbackUrl("Love it", null) as string);
    expect(url.searchParams.get("body")).toBe("Love it");
  });

  it("shortens a long first line for the title only", () => {
    const text = "a".repeat(200);
    const url = new URL(feedbackUrl(text, null) as string);
    expect(url.searchParams.get("title")).toHaveLength(80);
    expect(url.searchParams.get("body")).toBe(text);
  });

  it("refuses what GitHub would cut off, counting how letters grow in a link", () => {
    expect(feedbackUrl("a".repeat(MAX_URL), null)).toBeNull();
    expect(feedbackUrl("हि".repeat(1_000), null)).toBeNull();
  });
});
