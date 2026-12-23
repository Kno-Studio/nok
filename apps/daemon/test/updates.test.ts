import { describe, expect, it } from "vitest";
import { createReleaseCheck, isNewer } from "../src/agents/updates.ts";

describe("isNewer", () => {
  it("compares releases as numbers", () => {
    expect(isNewer("2.1.356", "2.1.347")).toBe(true);
    expect(isNewer("2.10.0", "2.9.9")).toBe(true);
    expect(isNewer("2.1.347", "2.1.347")).toBe(false);
    expect(isNewer("2.1.352", "2.1.356")).toBe(false);
    expect(isNewer("soon", "2.1.347")).toBe(false);
  });
});

describe("createReleaseCheck", () => {
  it("asks again once the answer is old, or straight away after a failure", async () => {
    const answers: unknown[] = [new Error("offline"), { version: "1.0.0" }, { version: "1.1.0" }];
    let time = 0;
    const latest = createReleaseCheck({
      url: "https://registry.test/cli",
      fetchJson: async () => {
        const answer = answers.shift();
        if (answer instanceof Error) throw answer;
        return answer;
      },
      maxAgeMs: 100,
      now: () => time,
    });
    expect(await latest()).toBeNull();
    expect(await latest()).toBe("1.0.0");
    time = 99;
    expect(await latest()).toBe("1.0.0");
    time = 100;
    expect(await latest()).toBe("1.1.0");
  });
});
