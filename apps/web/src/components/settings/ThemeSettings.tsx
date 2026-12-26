import { Segmented } from "@nok/ui/components/segmented";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { ThemePicker } from "@nok/ui/components/theme-picker";
import { PALETTES, setAppearance, useAppearance } from "@/state/appearance";
import { setTheme, type Theme, useUi } from "@/state/ui";

const MODES: { id: Theme; label: string }[] = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

/** Light or dark, and which theme. */
export function ThemeSettings({ title }: { title?: string }) {
  const theme = useUi((s) => s.theme);
  const palette = useAppearance((a) => a.palette);
  return (
    <SettingGroup title={title}>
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
  );
}
