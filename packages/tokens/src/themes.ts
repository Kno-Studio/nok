import { oklch } from "./color.ts";
import { mix, type Palette, type Recipe, type ThemeName } from "./palette.ts";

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

/** Each theme has a light and a dark side, so following the system works in all of them. */
const recipes = {
  nok: {
    dark: {
      page: 0.165,
      grey: [0.004, 286],
      ink: [0.004, 286],
      text: [0.6, 0.68, 0.82, 0.97],
      ...DARK,
    },
    light: {
      page: 1,
      grey: [0.004, 286],
      ink: [0.004, 286],
      text: [0.64, 0.5, 0.4, 0.16],
      ...LIGHT,
    },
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
  stone: {
    dark: {
      page: 0.175,
      grey: [0.009, 60],
      ink: [0.006, 70],
      text: [0.61, 0.69, 0.82, 0.97],
      ...DARK,
    },
    light: {
      page: 0.98,
      grey: [0.008, 75],
      ink: [0.01, 60],
      text: [0.62, 0.48, 0.38, 0.18],
      ...LIGHT,
    },
  },
  slate: {
    dark: {
      page: 0.185,
      grey: [0.03, 262],
      ink: [0.014, 255],
      text: [0.61, 0.7, 0.83, 0.97],
      ...DARK,
    },
    light: {
      page: 0.985,
      grey: [0.006, 258],
      ink: [0.035, 260],
      text: [0.62, 0.485, 0.39, 0.21],
      ...LIGHT,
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
  /** After Nord: polar night, snow storm, frost and aurora. */
  nordic: {
    dark: {
      page: 0.29,
      surfaces: [0.312, 0.335, 0.358, 0.38, 0.47],
      grey: [0.022, 264],
      ink: [0.009, 262],
      text: [0.67, 0.77, 0.86, 0.95],
      add: oklch(0.82, 0.08, 131),
      del: oklch(0.79, 0.09, 15),
      edit: oklch(0.85, 0.09, 85),
      run: oklch(0.78, 0.08, 330),
      look: oklch(0.8, 0.065, 217),
    },
    light: {
      page: 0.98,
      grey: [0.008, 262],
      ink: [0.024, 264],
      text: [0.61, 0.48, 0.41, 0.31],
      add: oklch(0.47, 0.09, 135),
      del: oklch(0.5, 0.14, 15),
      edit: oklch(0.49, 0.1, 70),
      run: oklch(0.49, 0.11, 330),
      look: oklch(0.49, 0.09, 245),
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
  /** Pure black, for OLED screens; pure white by day. */
  black: {
    dark: {
      flat: true,
      page: 0,
      surfaces: [0, 0.18, 0.225, 0.26, 0.37],
      grey: [0, 0],
      ink: [0, 0],
      text: [0.58, 0.68, 0.82, 1],
      ...DARK,
    },
    light: {
      flat: true,
      page: 1,
      grey: [0, 0],
      ink: [0, 0],
      text: [0.64, 0.48, 0.36, 0],
      ...LIGHT,
    },
  },
} satisfies Record<string, Record<ThemeName, Recipe>>;

export type PaletteName = keyof typeof recipes;

export const paletteNames = Object.keys(recipes) as PaletteName[];

export const palettes = Object.fromEntries(
  Object.entries(recipes).map(([name, { light, dark }]) => [
    name,
    { light: mix("light", light), dark: mix("dark", dark) },
  ]),
) as Record<PaletteName, Record<ThemeName, Palette>>;
