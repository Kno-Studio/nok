import { defaultPalette, type PaletteName, paletteNames } from "@nok/tokens";
import type { SceneName } from "@nok/ui/lib/ascii-scenes";
import { createStore, readJson, useStore, writeJson } from "@/lib/store";

export type StartScene = Exclude<SceneName, "mark"> | "off";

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

export const START_SCENES: { id: StartScene; label: string }[] = [
  { id: "tide", label: "Tide" },
  { id: "rain", label: "Rain" },
  { id: "stars", label: "Stars" },
  { id: "life", label: "Life" },
  { id: "off", label: "Off" },
];

const KEY = "nok.appearance";
const DEFAULTS: Appearance = {
  palette: defaultPalette,
  scene: "tide",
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

/** The next moving scene; "off" is only in Settings. */
export function nextScene() {
  const moving = START_SCENES.filter(({ id }) => id !== "off");
  const at = moving.findIndex(({ id }) => id === appearance.get().scene);
  setAppearance({ scene: moving[(at + 1) % moving.length]?.id ?? "tide" });
}
