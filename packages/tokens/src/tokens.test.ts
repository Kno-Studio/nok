import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "./color.ts";
import { renderThemeCss, renderTokensCss } from "./css.ts";
import { palettes, type ThemeName } from "./palette.ts";
import { type } from "./scale.ts";

const read = (name: string) => readFileSync(new URL(`../css/${name}`, import.meta.url), "utf8");
const themes: ThemeName[] = ["light", "dark"];

describe("generated css", () => {
  it("is up to date with the TS source (run pnpm --filter @nok/tokens build:css)", () => {
    expect(read("tokens.css")).toBe(renderTokensCss());
    expect(read("theme.css")).toBe(renderThemeCss());
  });
});

describe("names", () => {
  it("never reuse a text size for a colour, since both become text-* utilities", () => {
    const sizes = Object.keys(type);
    for (const color of Object.keys(palettes.light)) expect(sizes).not.toContain(color);
  });
});

describe.each(themes)("%s contrast", (theme) => {
  const p = palettes[theme];
  const surfaces = [p.canvas, p.raised, p.hover, p.selected];

  it("keeps every text grey at WCAG AA (4.5:1) on every surface", () => {
    for (const fg of [p.fg, p["fg-2"], p["fg-3"]]) {
      for (const bg of surfaces) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps placeholders and disabled text at 3:1", () => {
    for (const bg of [p.canvas, p.raised]) {
      expect(contrast(p["fg-4"], bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps diff and danger text readable on their backgrounds", () => {
    expect(contrast(p["add-fg"], p["add-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p["del-fg"], p["del-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.danger, p.canvas)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps ink and on-ink apart for solid buttons", () => {
    expect(contrast(p.ink, p["on-ink"])).toBeGreaterThanOrEqual(7);
  });
});
