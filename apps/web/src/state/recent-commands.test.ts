import { describe, expect, it } from "vitest";
import { byRecent, withNewest } from "./recent-commands";

const ids = (commands: { id: string }[]) => commands.map(({ id }) => id).join("");
const commands = [..."abcd"].map((id) => ({ id }));

describe("recent commands", () => {
  it("keeps each command once, newest first", () => {
    expect(withNewest(["a", "b"], "b")).toEqual(["b", "a"]);
    expect(withNewest(Array.from({ length: 20 }, String), "new")).toHaveLength(20);
  });

  it("sorts used commands first and leaves the rest alone", () => {
    expect(ids(byRecent(commands, ["d", "b"]))).toBe("dbac");
    expect(ids(byRecent(commands, []))).toBe("abcd");
  });

  it("ignores commands that no longer exist", () => {
    expect(ids(byRecent(commands, ["gone", "c"]))).toBe("cabd");
  });
});
