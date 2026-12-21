import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@nok/ui/components/dialog";
import { Keys } from "@/shortcuts/Keys";
import { SHORTCUT_GROUPS, SHORTCUTS } from "@/shortcuts/registry";
import { ui, useUi } from "@/state/ui";

/** ⌘/: every shortcut from the registry, so the sheet can't list one that doesn't work. */
export function ShortcutSheet() {
  const open = useUi((s) => s.shortcutsOpen);
  return (
    <Dialog open={open} onOpenChange={(shortcutsOpen) => ui.set({ shortcutsOpen })}>
      <DialogContent>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription className="sr-only">Every shortcut Nok has.</DialogDescription>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group} className="flex flex-col gap-1">
              <h3 className="text-xs text-fg-3">{group}</h3>
              <dl className="flex flex-col">
                {SHORTCUTS.filter((s) => s.group === group).map((s) => (
                  <div key={s.id} className="flex h-row items-center justify-between gap-4">
                    <dt className="text-sm text-fg-2">{s.label}</dt>
                    <dd>
                      <Keys id={s.id} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
