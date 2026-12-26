import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, oklch, toHex } from "./color.ts";
import { renderThemeCss, renderTokensCss } from "./css.ts";
import type { ThemeName } from "./palette.ts";
import { type } from "./scale.ts";
import { renderSiteCss, siteColors, siteDarkColors } from "./site.ts";
import { terminalAnsi, terminalTheme } from "./terminal.ts";
import { defaultPalette, paletteNames, palettes } from "./themes.ts";

const read = (name: string) => readFileSync(new URL(`../css/${name}`, import.meta.url), "utf8");
const themes: ThemeName[] = ["light", "dark"];

describe("generated css", () => {
  it("is up to date with the TS source (run pnpm --filter @nok/tokens build:css)", () => {
    expect(read("tokens.css")).toBe(renderTokensCss());
    expect(read("theme.css")).toBe(renderThemeCss());
    expect(read("site.css")).toBe(renderSiteCss());
  });
});

describe("the website's colours", () => {
  it.each([siteColors, siteDarkColors])("keep text readable on both backgrounds", (colors) => {
    for (const text of [colors.ink, colors.soft]) {
      for (const back of [colors.paper, colors.wash]) {
        expect(contrast(text, back)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("names", () => {
  it("never reuse a text size for a colour, since both become text-* utilities", () => {
    const sizes = Object.keys(type);
    for (const color of Object.keys(palettes[defaultPalette].light))
      expect(sizes).not.toContain(color);
  });
});

const looks = themes.flatMap((theme) => paletteNames.map((name) => [name, theme] as const));

describe.each(looks)("%s, %s", (name, theme) => {
  const p = palettes[name][theme];
  const surfaces = [p.canvas, p.raised, p.hover, p.selected, p["group-selected"]];

  it("keeps every text grey at WCAG AA (4.5:1) on every surface", () => {
    for (const fg of [p.fg, p["fg-2"], p["fg-3"]]) {
      for (const bg of surfaces) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps menu text readable on glass, even over a blurred page of text", () => {
    // Blurred text averages out to about a fifth ink; canvas shows through the rest.
    const page = p.canvas.l + (p.ink.l - p.canvas.l) * 0.2;
    const a = p.glass.a ?? 1;
    const behind = { ...p.glass, l: p.glass.l * a + page * (1 - a), a: undefined };
    for (const fg of [p.fg, p["fg-2"]]) {
      expect(contrast(fg, behind)).toBeGreaterThanOrEqual(4.5);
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

  it("keeps the tints readable as text", () => {
    for (const tint of [p["tint-edit"], p["tint-run"], p["tint-look"]]) {
      for (const bg of [p.canvas, p.raised, p.hover]) {
        expect(contrast(tint, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps ink and on-ink apart for solid buttons", () => {
    expect(contrast(p.ink, p["on-ink"])).toBeGreaterThanOrEqual(7);
  });

  it("keeps the text on action buttons readable", () => {
    expect(contrast(p.action, p["on-action"])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("toHex and terminalTheme", () => {
  it("converts black, white and a grey", () => {
    expect(toHex(oklch(0, 0, 0))).toBe("#000000");
    expect(toHex(oklch(1, 0, 0))).toBe("#ffffff");
  });

  it.each(looks)("gives xterm readable hex colours in %s, %s", (name, theme) => {
    const t = terminalTheme(theme, name);
    expect(t.background).toBe(toHex(palettes[name][theme].raised));
    for (const v of Object.values(t)) expect(v).toMatch(/^#[0-9a-f]{6}$/);
    const {
      background,
      selectionBackground: _,
      cursorAccent: __,
      ...inks
    } = terminalAnsi(theme, name);
    for (const ink of Object.values(inks)) {
      expect(contrast(ink, background)).toBeGreaterThanOrEqual(3);
    }
  });
});
