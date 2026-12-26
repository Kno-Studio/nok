import { type Oklch, oklch, toHex } from "./color.ts";
import type { ThemeName } from "./palette.ts";
import { defaultPalette, type PaletteName, palettes } from "./themes.ts";

const HUES = { red: 25, green: 150, yellow: 85, blue: 255, magenta: 320, cyan: 200 } as const;
type Hue = keyof typeof HUES;

/**
 * Programs in the terminal still print colour; keep it, but muted so it sits in a monochrome
 * app. Red and green reuse the diff colours.
 */
export function terminalAnsi(theme: ThemeName, palette: PaletteName = defaultPalette) {
  const p = palettes[palette][theme];
  const dark = theme === "dark";
  const colour = (hue: Hue, bright: boolean): Oklch =>
    oklch(dark ? (bright ? 0.82 : 0.74) : bright ? 0.48 : 0.42, 0.1, HUES[hue]);
  const pick = (hue: Hue, bright: boolean) =>
    hue === "red" ? p["del-fg"] : hue === "green" ? p["add-fg"] : colour(hue, bright);
  const colors = {} as Record<string, Oklch>;
  for (const hue of Object.keys(HUES) as Hue[]) {
    colors[hue] = pick(hue, false);
    colors[`bright${hue[0]?.toUpperCase()}${hue.slice(1)}`] = pick(hue, true);
  }
  return {
    background: p.raised,
    foreground: p.fg,
    cursor: p.ink,
    cursorAccent: p.raised,
    selectionBackground: p.selected,
    // Prompts print in "black" or "white" assuming one background; keep both readable on ours.
    black: dark ? p["fg-3"] : p.fg,
    brightBlack: p["fg-3"],
    white: dark ? p["fg-2"] : p["fg-3"],
    brightWhite: dark ? p.fg : p["fg-2"],
    ...colors,
  };
}

/** An xterm.js theme object for the given app theme, as hex strings. */
export function terminalTheme(theme: ThemeName, palette?: PaletteName): Record<string, string> {
  return Object.fromEntries(
    Object.entries(terminalAnsi(theme, palette)).map(([k, v]) => [k, toHex(v)]),
  );
}
