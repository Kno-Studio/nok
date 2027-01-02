import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { Switch } from "@nok/ui/components/switch";
import { ChevronDown } from "lucide-react";
import {
  MOVING_SCENES,
  type StartScene,
  setAppearance,
  THEME_SCENES,
  useAppearance,
} from "@/state/appearance";
import { ThemeSettings } from "./ThemeSettings";

export function AppearanceSettings() {
  const { treeLines, swipeProfiles, scene, palette } = useAppearance((a) => a);
  const themed = MOVING_SCENES.find(({ id }) => id === THEME_SCENES[palette])?.label;
  const scenes: { id: StartScene; label: string }[] = [
    { id: "theme", label: `Match the theme (${themed})` },
    ...MOVING_SCENES,
    { id: "off", label: "Off" },
  ];
  return (
    <>
      <ThemeSettings title="Theme" />
      <SettingGroup title="New thread">
        <SettingRow
          label="Scene"
          hint="Moves quietly behind an empty thread. Click the logo there for the next one."
          control={
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="soft" />} aria-label="Scene">
                {scenes.find(({ id }) => id === scene)?.label}
                <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-48">
                <DropdownMenuRadioGroup
                  value={scene}
                  onValueChange={(next: StartScene) => setAppearance({ scene: next })}
                >
                  {scenes.map(({ id, label }) => (
                    <DropdownMenuRadioItem key={id} value={id}>
                      {label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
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
