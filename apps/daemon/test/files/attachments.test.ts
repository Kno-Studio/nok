import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Attachments, createAttachments } from "../../src/files/attachments.ts";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

let dir: string;
let store: Attachments;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "nok-attachments-"));
  store = createAttachments(join(dir, "attachments"));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe("attachments", () => {
  it("keeps an image under a random name only its owner can read", async () => {
    const id = await store.add("image/png", PNG.toString("base64"));
    expect(id).toMatch(/^[a-f0-9]{32}\.png$/);
    expect(await store.read(id)).toEqual({ mime: "image/png", base64: PNG.toString("base64") });
    expect((await stat(join(dir, "attachments", id))).mode & 0o777).toBe(0o600);
  });

  it("refuses a file that isn't the image type it claims", async () => {
    await expect(store.add("image/jpeg", PNG.toString("base64"))).rejects.toThrow(/valid image/);
    await expect(store.add("image/png", Buffer.from("hello").toString("base64"))).rejects.toThrow(
      /valid image/,
    );
  });

  it("refuses anything over 5 MB", async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    await expect(store.add("image/png", big.toString("base64"))).rejects.toThrow(/5 MB/);
  });

  it("removes an image, and doesn't mind one that's already gone", async () => {
    const id = await store.add("image/png", PNG.toString("base64"));
    store.remove([id, `${"c".repeat(32)}.png`]);
    await expect(store.read(id)).rejects.toThrow(/gone/);
  });

  it("never reads outside its folder", async () => {
    expect(() => store.locate("../nok.db")).toThrow();
    expect(() => store.locate(`${"a".repeat(32)}.txt`)).toThrow();
    await expect(store.read(`${"b".repeat(32)}.png`)).rejects.toThrow(/gone/);
    expect(await readdir(join(dir, "attachments"))).toHaveLength(1);
  });
});
