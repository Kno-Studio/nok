import { type Oklch, oklch } from "./color.ts";

export type ThemeName = "light" | "dark";

/** Zinc-like neutral hue with a trace of chroma, so greys don't read as dead. */
const HUE = 286;
const CHROMA = 0.004;

const ramp = (lightness: number[]): Oklch[] => lightness.map((l) => oklch(l, CHROMA, HUE));

/** Twelve greys per theme, darkest-to-lightest role order: 1 is the page, 12 is ink. */
export const grays: Record<ThemeName, Oklch[]> = {
  dark: ramp([0.165, 0.195, 0.225, 0.255, 0.285, 0.325, 0.385, 0.47, 0.6, 0.68, 0.82, 0.97]),
  light: ramp([1, 0.983, 0.962, 0.94, 0.918, 0.89, 0.86, 0.79, 0.64, 0.5, 0.4, 0.16]),
};

/** Every colour the app may use. Colour beyond grey only carries meaning: diffs, failure, and
 * what kind of thing the agent did. */
export interface Palette {
  canvas: Oklch;
  raised: Oklch;
  hover: Oklch;
  selected: Oklch;
  /** A card of sidebar rows, and its rows when hovered and selected. */
  group: Oklch;
  "group-hover": Oklch;
  "group-selected": Oklch;
  inset: Oklch;
  line: Oklch;
  "line-strong": Oklch;
  fg: Oklch;
  "fg-2": Oklch;
  "fg-3": Oklch;
  "fg-4": Oklch;
  ink: Oklch;
  "on-ink": Oklch;
  "add-fg": Oklch;
  "add-bg": Oklch;
  "del-fg": Oklch;
  "del-bg": Oklch;
  danger: Oklch;
  /** Changing files (and Full access), running commands, reading and searching. */
  "tint-edit": Oklch;
  "tint-run": Oklch;
  "tint-look": Oklch;
  /** Dims the page behind a dialog. */
  scrim: Oklch;
  /** Menus and popovers: see-through, over a blur. Rows on it highlight with `glass-hover`. */
  glass: Oklch;
  "glass-hover": Oklch;
}

type OwnPerTheme =
  | "tint-edit"
  | "tint-run"
  | "tint-look"
  | "add-fg"
  | "add-bg"
  | "del-fg"
  | "del-bg"
  | "scrim"
  | "glass"
  | "glass-hover";

function semantic(g: Oklch[], own: Pick<Palette, OwnPerTheme>) {
  const step = (n: number) => g[n - 1] as Oklch;
  return {
    canvas: step(1),
    raised: step(2),
    hover: step(3),
    selected: step(4),
    group: step(3),
    "group-hover": step(4),
    "group-selected": step(5),
    inset: step(3),
    line: step(5),
    "line-strong": step(7),
    fg: step(12),
    "fg-2": step(11),
    "fg-3": step(10),
    "fg-4": step(9),
    ink: step(12),
    "on-ink": step(1),
    ...own,
    danger: own["del-fg"],
  } satisfies Palette;
}

export const palettes: Record<ThemeName, Palette> = {
  dark: semantic(grays.dark, {
    "add-fg": oklch(0.8, 0.15, 150),
    "add-bg": oklch(0.27, 0.05, 152),
    "del-fg": oklch(0.75, 0.15, 25),
    "del-bg": oklch(0.27, 0.05, 22),
    "tint-edit": oklch(0.8, 0.13, 75),
    "tint-run": oklch(0.76, 0.12, 300),
    "tint-look": oklch(0.77, 0.1, 240),
    scrim: oklch(0, 0, 0, 0.55),
    glass: oklch(0.26, CHROMA, HUE, 0.3),
    "glass-hover": oklch(1, 0, 0, 0.08),
  }),
  light: semantic(grays.light, {
    "add-fg": oklch(0.5, 0.13, 150),
    "add-bg": oklch(0.96, 0.03, 152),
    "del-fg": oklch(0.52, 0.18, 25),
    "del-bg": oklch(0.96, 0.025, 20),
    "tint-edit": oklch(0.52, 0.11, 65),
    "tint-run": oklch(0.5, 0.17, 300),
    "tint-look": oklch(0.5, 0.13, 250),
    scrim: oklch(0, 0, 0, 0.25),
    glass: oklch(0.985, CHROMA, HUE, 0.3),
    "glass-hover": oklch(0, 0, 0, 0.06),
  }),
};

export const shadows: Record<ThemeName, { float: string }> = {
  dark: { float: "0 4px 12px oklch(0 0 0 / 0.4), 0 16px 40px oklch(0 0 0 / 0.5)" },
  light: { float: "0 4px 12px oklch(0 0 0 / 0.08), 0 16px 40px oklch(0 0 0 / 0.1)" },
};
