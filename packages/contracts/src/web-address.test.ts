import { expect, it } from "vitest";
import { isLocalUrl, toWebUrl } from "./web-address.ts";

it("completes what someone types", () => {
  expect(toWebUrl(" localhost:3000/cart ")).toBe("http://localhost:3000/cart");
  expect(toWebUrl("127.0.0.1:8080")).toBe("http://127.0.0.1:8080/");
  expect(toWebUrl("example.com")).toBe("https://example.com/");
  expect(toWebUrl("http://example.com")).toBe("http://example.com/");
});

it("refuses what isn't a web address", () => {
  for (const typed of ["", "shoes", "two words.com", "file:///etc", "javascript:alert(1)"])
    expect(toWebUrl(typed)).toBeNull();
});

it("knows this computer from a site that looks like it", () => {
  expect(isLocalUrl("http://localhost:3000")).toBe(true);
  expect(isLocalUrl("http://shop.localhost")).toBe(true);
  expect(isLocalUrl("https://localhost.example.com")).toBe(false);
  expect(isLocalUrl("http://192.168.1.4")).toBe(false);
});
