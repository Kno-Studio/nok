import type { PaletteName } from "@nok/tokens";
import { Segmented } from "@nok/ui/components/segmented";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { Switch } from "@nok/ui/components/switch";
import { ThemePicker } from "@nok/ui/components/theme-picker";
import { type Appearance, setAppearance, useAppearance } from "@/state/appearance";
import { setTheme, type Theme, useUi } from "@/state/ui";

const MODES: { id: Theme; label: string }[] = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];
const PALETTES: { id: PaletteName; label: string }[] = [
  { id: "nok", label: "Nok" },
  { id: "paper", label: "Paper" },
  { id: "stone", label: "Stone" },
  { id: "slate", label: "Slate" },
  { id: "flat", label: "Flat" },
  { id: "nordic", label: "Nordic" },
  { id: "gruvbox", label: "Gruvbox" },
  { id: "black", label: "Black" },
];
const SIDES: { id: Appearance["sidebarSide"]; label: string }[] = [
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
];

export function AppearanceSettings() {
  const theme = useUi((s) => s.theme);
  const { palette, sidebarSide, treeLines, swipeProfiles } = useAppearance((a) => a);
  return (
    <>
      <SettingGroup title="Theme">
        <SettingRow
          label="Mode"
          control={<Segmented label="Mode" options={MODES} value={theme} onChange={setTheme} />}
        />
        <div className="p-4">
          <ThemePicker
            label="Theme"
            options={PALETTES}
            value={palette}
            onChange={(next) => setAppearance({ palette: next })}
          />
        </div>
      </SettingGroup>
      <SettingGroup title="Layout">
        <SettingRow
          label="Sidebar"
          hint="The workbench goes on the other side."
          control={
            <Segmented
              label="Sidebar"
              options={SIDES}
              value={sidebarSide}
              onChange={(side) => setAppearance({ sidebarSide: side })}
            />
          }
        />
      </SettingGroup>
      <SettingGroup title="Sidebar">
        <SettingRow
          label="Tree lines"
          hint="Connect threads to their project."
          control={
            <Switch
              aria-label="Tree lines"
              checked={treeLines}
              onCheckedChange={(on) => setAppearance({ treeLines: on })}
            />
          }
        />
        <SettingRow
          label="Swipe between profiles"
          hint="With two fingers. The dots still switch when it’s off."
          control={
            <Switch
              aria-label="Swipe between profiles"
              checked={swipeProfiles}
              onCheckedChange={(on) => setAppearance({ swipeProfiles: on })}
            />
          }
        />
      </SettingGroup>
    </>
  );
}
