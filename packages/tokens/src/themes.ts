import { oklch } from "./color.ts";
import { mix, type Palette, type Recipe, type ThemeName } from "./palette.ts";
import { fonts, radius } from "./scale.ts";
import { siteColors, siteDarkColors, siteFonts } from "./site.ts";

type Colours = Pick<Recipe, "add" | "del" | "edit" | "run" | "look">;

const DARK: Colours = {
  add: oklch(0.8, 0.15, 150),
  del: oklch(0.75, 0.15, 25),
  edit: oklch(0.8, 0.13, 75),
  run: oklch(0.76, 0.12, 300),
  look: oklch(0.77, 0.1, 240),
};
const LIGHT: Colours = {
  add: oklch(0.49, 0.13, 150),
  del: oklch(0.51, 0.18, 25),
  edit: oklch(0.51, 0.11, 65),
  run: oklch(0.5, 0.17, 300),
  look: oklch(0.5, 0.13, 250),
};

/** The website's own colours, turned into a theme's recipe. */
const fromSite = ({ paper, wash, line, soft, ink }: typeof siteColors, faint: number) => ({
  flat: true,
  page: paper.l,
  surfaces: [paper.l, (paper.l + wash.l) / 2, wash.l, (wash.l + line.l) / 2, line.l],
  grey: [paper.c, paper.h] as [number, number],
  ink: [ink.c, ink.h] as [number, number],
  text: [faint, soft.l, (soft.l + ink.l) / 2, ink.l] as [number, number, number, number],
});

/** Each theme has a light and a dark side, so following the system works in all of them. */
const recipes = {
  /** The default, in the website's look: ink on paper, square corners, thin lines. */
  nok: {
    dark: { ...fromSite(siteDarkColors, 0.56), ...DARK },
    light: { ...fromSite(siteColors, 0.6), ...LIGHT },
  },
  /** Neutral black and ivory, after paper.design. */
  paper: {
    dark: {
      page: 0.18,
      grey: [0, 0],
      ink: [0.015, 107],
      text: [0.6, 0.69, 0.82, 0.95],
      ...DARK,
      look: oklch(0.76, 0.09, 265),
    },
    light: {
      page: 0.985,
      grey: [0.009, 95],
      ink: [0.004, 95],
      text: [0.62, 0.48, 0.38, 0.17],
      ...LIGHT,
      look: oklch(0.49, 0.14, 265),
    },
  },
  flat: {
    dark: {
      flat: true,
      page: 0.2,
      grey: [0, 0],
      ink: [0, 0],
      text: [0.61, 0.69, 0.82, 0.96],
      ...DARK,
    },
    light: {
      flat: true,
      page: 1,
      grey: [0, 0],
      ink: [0, 0],
      text: [0.64, 0.5, 0.4, 0.18],
      ...LIGHT,
    },
  },
  gruvbox: {
    dark: {
      page: 0.255,
      grey: [0.008, 60],
      ink: [0.05, 88],
      text: [0.66, 0.76, 0.83, 0.895],
      add: oklch(0.78, 0.15, 112),
      del: oklch(0.76, 0.14, 28),
      edit: oklch(0.83, 0.15, 84),
      run: oklch(0.77, 0.09, 0),
      look: oklch(0.77, 0.06, 175),
    },
    light: {
      page: 0.955,
      grey: [0.05, 95],
      ink: [0.012, 55],
      text: [0.59, 0.46, 0.4, 0.3],
      add: oklch(0.48, 0.11, 115),
      del: oklch(0.47, 0.17, 29),
      edit: oklch(0.49, 0.11, 70),
      run: oklch(0.48, 0.13, 345),
      look: oklch(0.47, 0.08, 215),
    },
  },
  /** After set.space: black, ivory and slate, with one orange action. */
  dune: {
    dark: {
      flat: true,
      page: 0,
      surfaces: [0, 0.218, 0.273, 0.273, 0.4],
      grey: [0, 0],
      ink: [0.014, 102],
      quiet: [0.021, 246],
      action: oklch(0.68, 0.214, 40),
      text: [0.56, 0.68, 0.85, 0.99],
      ...DARK,
      del: oklch(0.72, 0.17, 18),
      edit: oklch(0.77, 0.09, 68),
      look: oklch(0.74, 0.1, 256),
    },
    light: {
      flat: true,
      page: 1,
      surfaces: [1, 0.97, 0.949, 0.92, 0.83],
      grey: [0.001, 106],
      ink: [0, 0],
      quiet: [0.021, 246],
      action: oklch(0.68, 0.214, 40),
      text: [0.64, 0.5, 0.36, 0],
      ...LIGHT,
      del: oklch(0.5, 0.19, 18),
      edit: oklch(0.5, 0.08, 68),
      look: oklch(0.5, 0.11, 256),
    },
  },
} satisfies Record<string, Record<ThemeName, Recipe>>;

export type PaletteName = keyof typeof recipes;

export const defaultPalette: PaletteName = "nok";

export const paletteNames = Object.keys(recipes) as PaletteName[];

export const palettes = Object.fromEntries(
  Object.entries(recipes).map(([name, { light, dark }]) => [
    name,
    { light: mix("light", light), dark: mix("dark", dark) },
  ]),
) as Record<PaletteName, Record<ThemeName, Palette>>;

type Corner = Exclude<keyof typeof radius, "full">;

/** The interface font and corners, the same by day and night. */
export interface Shape {
  sans: string;
  radius: Record<Corner, number>;
}

const { full: _, ...corners } = radius;
const shapes: Partial<Record<PaletteName, Shape>> = {
  dune: { sans: fonts.mono, radius: { control: 3, row: 4, panel: 6, composer: 12 } },
  nok: { sans: siteFonts.sans, radius: { control: 0, row: 0, panel: 0, composer: 0 } },
};

export const shapeOf = (name: PaletteName): Shape =>
  shapes[name] ?? { sans: fonts.sans, radius: corners };
