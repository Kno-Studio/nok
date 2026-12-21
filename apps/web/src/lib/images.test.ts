import { describe, expect, it } from "vitest";
import { imageProblem, toBase64 } from "./images";

describe("images", () => {
  it("takes the four formats the agents read, up to 5 MB", () => {
    expect(imageProblem({ type: "image/png", size: 10, name: "a.png" })).toBeNull();
    expect(imageProblem({ type: "image/svg+xml", size: 10, name: "a.svg" })).toMatch(/isn’t/);
    expect(imageProblem({ type: "image/jpeg", size: 6 * 1024 * 1024, name: "b.jpg" })).toMatch(
      /over 5 MB/,
    );
  });

  it("encodes large files without overflowing the stack", async () => {
    const big = new Blob([new Uint8Array(200_000).fill(65)]);
    const encoded = await toBase64(big);
    expect(atob(encoded)).toHaveLength(200_000);
  });
});
