import type { PaletteName } from "@nok/tokens";
import { createStore, readJson, useStore, writeJson } from "@/lib/store";

export interface Appearance {
  palette: PaletteName;
  /** The workbench takes the other side. */
  sidebarSide: "left" | "right";
  treeLines: boolean;
  swipeProfiles: boolean;
}

const KEY = "nok.appearance";
const DEFAULTS: Appearance = {
  palette: "nok",
  sidebarSide: "left",
  treeLines: true,
  swipeProfiles: true,
};

const appearance = createStore<Appearance>({
  ...DEFAULTS,
  ...readJson<Partial<Appearance>>(KEY, {}),
});

export const useAppearance = <S>(select: (a: Appearance) => S) => useStore(appearance, select);

export function setAppearance(patch: Partial<Appearance>) {
  appearance.set(patch);
  writeJson(KEY, appearance.get());
}
