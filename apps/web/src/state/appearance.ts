import { defaultPalette, type PaletteName, paletteNames } from "@nok/tokens";
import { createStore, readJson, useStore, writeJson } from "@/lib/store";

export interface Appearance {
  palette: PaletteName;
  treeLines: boolean;
  swipeProfiles: boolean;
}

const KEY = "nok.appearance";
const DEFAULTS: Appearance = {
  palette: defaultPalette,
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
