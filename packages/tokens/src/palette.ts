import { type Oklch, oklch } from "./color.ts";

export type ThemeName = "light" | "dark";

/** Every colour the app may use. Colour beyond the greys only carries meaning: diffs, failure,
 * and what kind of thing the agent did. */
export interface Palette {
  canvas: Oklch;
  raised: Oklch;
  hover: Oklch;
  selected: Oklch;
  /** A card of sidebar rows, and its rows when hovered and selected. */
  group: Oklch;
  "group-hover": Oklch;
  "group-selected": Oklch;
  /** A block in the thread: your messages, code, notices. */
  block: Oklch;
  inset: Oklch;
  line: Oklch;
  "line-strong": Oklch;
  /** Between the panes. Only seen where they share one colour. */
  edge: Oklch;
  fg: Oklch;
  "fg-2": Oklch;
  "fg-3": Oklch;
  "fg-4": Oklch;
  ink: Oklch;
  "on-ink": Oklch;
  /** Solid buttons and switches that are on. Ink, unless the theme has its own colour for it. */
  action: Oklch;
  "on-action": Oklch;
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

type Hue = [chroma: number, hue: number];

/** What a theme says about itself; the rest of its colours follow from this. */
export interface Recipe {
  /** Lightness of the page. The surfaces above it step away from it. */
  page: number;
  /** Lightness of the surfaces after the page, where the usual steps don't suit. */
  surfaces?: number[];
  grey: Hue;
  /** Text, and solid buttons without an `action`. */
  ink: Hue;
  /** Placeholders and quiet text, where they differ from ink. */
  quiet?: Hue;
  /** Solid buttons, light enough for black text. */
  action?: Oklch;
  /** Lightness of placeholders, quiet text, softer text and ink. */
  text: [number, number, number, number];
  /** One surface for everything, with lines between the panes. */
  flat?: boolean;
  add: Oklch;
  del: Oklch;
  edit: Oklch;
  run: Oklch;
  look: Oklch;
}

/** How far each surface is from the page: raised, hover, selected, line, strong line. */
const STEPS: Record<ThemeName, number[]> = {
  dark: [0.03, 0.06, 0.09, 0.12, 0.22],
  light: [-0.017, -0.038, -0.06, -0.082, -0.14],
};

/** What differs between light and dark whatever the theme. */
const MODES = {
  dark: { diff: 0.105, glass: 0.095, scrim: 0.55, sheen: oklch(1, 0, 0, 0.08) },
  light: { diff: -0.04, glass: -0.015, scrim: 0.25, sheen: oklch(0, 0, 0, 0.06) },
} as const;

export function mix(theme: ThemeName, recipe: Recipe): Palette {
  const {
    page,
    grey,
    ink,
    quiet = ink,
    action,
    text,
    flat = false,
    add,
    del,
    edit,
    run,
    look,
  } = recipe;
  const mode = MODES[theme];
  const surface = (l: number, a?: number) => oklch(l, ...grey, a);
  const written = (l: number, hue = ink) => oklch(l, ...hue);
  const steps = recipe.surfaces ?? STEPS[theme].map((step) => page + step);
  const [raised, hover, selected, line, strong] = steps.map((l) => surface(l)) as [
    Oklch,
    Oklch,
    Oklch,
    Oklch,
    Oklch,
  ];
  const canvas = surface(page);
  return {
    canvas,
    raised: flat ? canvas : raised,
    hover,
    selected,
    group: flat ? canvas : hover,
    "group-hover": flat ? hover : selected,
    "group-selected": flat ? selected : line,
    block: flat ? hover : raised,
    inset: hover,
    line,
    "line-strong": strong,
    edge: flat ? line : oklch(0, 0, 0, 0),
    fg: written(text[3]),
    "fg-2": written(text[2]),
    "fg-3": written(text[1], quiet),
    "fg-4": written(text[0], quiet),
    ink: written(text[3]),
    "on-ink": canvas,
    action: action ?? written(text[3]),
    "on-action": action ? oklch(0, 0, 0) : canvas,
    "add-fg": add,
    "add-bg": oklch(page + mode.diff, Math.min(add.c, theme === "dark" ? 0.05 : 0.03), add.h),
    "del-fg": del,
    "del-bg": oklch(page + mode.diff, Math.min(del.c, theme === "dark" ? 0.05 : 0.025), del.h),
    danger: del,
    "tint-edit": edit,
    "tint-run": run,
    "tint-look": look,
    scrim: oklch(0, 0, 0, mode.scrim),
    glass: surface(page + mode.glass, 0.5),
    "glass-hover": mode.sheen,
  };
}

const shade = (light: number, dark: number) =>
  `light-dark(oklch(0 0 0 / ${light}), oklch(0 0 0 / ${dark}))`;

export const shadows = {
  /** For what rests on the page, such as the message box. */
  rest: ` 0 1px 3px ${shade(0.05, 0.2)}`,
  // Broken as Biome breaks it, so formatting leaves the generated file alone.
  float: `\n    0 4px 12px ${shade(0.08, 0.4)},\n    0 16px 40px ${shade(0.1, 0.5)}`,
} as const;
