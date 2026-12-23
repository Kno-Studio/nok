import { SettingGroup } from "@nok/ui/components/setting-group";
import { Keys } from "@/shortcuts/Keys";
import { SHORTCUT_GROUPS, SHORTCUTS } from "@/shortcuts/registry";

export function ShortcutsSettings() {
  return SHORTCUT_GROUPS.map((group) => (
    <SettingGroup key={group} title={group}>
      {SHORTCUTS.filter((s) => s.group === group).map((s) => (
        <div key={s.id} className="flex h-10 items-center justify-between px-4 text-sm text-fg">
          {s.label}
          <Keys id={s.id} />
        </div>
      ))}
    </SettingGroup>
  ));
}
