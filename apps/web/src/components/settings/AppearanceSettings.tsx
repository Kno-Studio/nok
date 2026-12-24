import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { Switch } from "@nok/ui/components/switch";
import { setAppearance, useAppearance } from "@/state/appearance";
import { ThemeSettings } from "./ThemeSettings";

export function AppearanceSettings() {
  const { treeLines, swipeProfiles } = useAppearance((a) => a);
  return (
    <>
      <ThemeSettings title="Theme" />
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
