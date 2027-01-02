import { defaultPalette, type PaletteName, paletteNames } from "@nok/tokens";
import type { SceneName } from "@nok/ui/lib/ascii-scenes";
import { createStore, readJson, useStore, writeJson } from "@/lib/store";

type MovingScene = Exclude<SceneName, "mark">;
/** `theme` is the one that goes with the theme. */
export type StartScene = MovingScene | "theme" | "off";

export interface Appearance {
  palette: PaletteName;
  /** What moves behind a new thread. */
  scene: StartScene;
  treeLines: boolean;
  swipeProfiles: boolean;
}

export const PALETTES: { id: PaletteName; label: string }[] = [
  { id: "nok", label: "Nok" },
  { id: "paper", label: "Paper" },
  { id: "flat", label: "Flat" },
  { id: "gruvbox", label: "Gruvbox" },
  { id: "dune", label: "Dune" },
];

export const THEME_SCENES: Record<PaletteName, MovingScene> = {
  nok: "tide",
  paper: "ink",
  flat: "tiles",
  gruvbox: "embers",
  dune: "dunes",
};

export const MOVING_SCENES: { id: MovingScene; label: string }[] = [
  { id: "tide", label: "Tide" },
  { id: "ink", label: "Ink" },
  { id: "tiles", label: "Tiles" },
  { id: "embers", label: "Embers" },
  { id: "dunes", label: "Dunes" },
  { id: "rain", label: "Rain" },
  { id: "stars", label: "Stars" },
  { id: "life", label: "Life" },
];

const KEY = "nok.appearance";
const DEFAULTS: Appearance = {
  palette: defaultPalette,
  scene: "theme",
  treeLines: true,
  swipeProfiles: true,
};

const saved = { ...DEFAULTS, ...readJson<Partial<Appearance>>(KEY, {}) };
const appearance = createStore<Appearance>({
  ...saved,
  // The saved theme may be one Nok no longer has.
  palette: paletteNames.includes(saved.palette) ? saved.palette : defaultPalette,
});

export const useAppearance = <S>(select: (a: Appearance) => S) => useStore(appearance, select);

export function setAppearance(patch: Partial<Appearance>) {
  appearance.set(patch);
  writeJson(KEY, appearance.get());
}

/** What moves now, or null when it's off. */
export const sceneOf = ({ scene, palette }: Appearance): MovingScene | null =>
  scene === "off" ? null : scene === "theme" ? THEME_SCENES[palette] : scene;

export function nextScene() {
  const now = sceneOf(appearance.get());
  const at = MOVING_SCENES.findIndex(({ id }) => id === now);
  setAppearance({ scene: MOVING_SCENES[(at + 1) % MOVING_SCENES.length]?.id ?? "theme" });
}
