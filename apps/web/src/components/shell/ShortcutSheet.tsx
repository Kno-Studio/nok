import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@nok/ui/components/dialog";
import { Kbd } from "@nok/ui/components/kbd";
import { keyLabels, SHORTCUTS } from "@/shortcuts/registry";
import { ui, useUi } from "@/state/ui";

const GROUPS = ["General", "Thread", "Panes", "Profiles"] as const;

/** ⌘/: every shortcut from the registry, so the sheet can't list one that doesn't work. */
export function ShortcutSheet() {
  const open = useUi((s) => s.shortcutsOpen);
  return (
    <Dialog open={open} onOpenChange={(shortcutsOpen) => ui.set({ shortcutsOpen })}>
      <DialogContent>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription className="sr-only">Every shortcut Nok has.</DialogDescription>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {GROUPS.map((group) => (
            <section key={group} className="flex flex-col gap-1">
              <h3 className="text-xs text-fg-3">{group}</h3>
              <dl className="flex flex-col">
                {SHORTCUTS.filter((s) => s.group === group).map((s) => (
                  <div key={s.id} className="flex h-row items-center justify-between gap-4">
                    <dt className="text-sm text-fg-2">{s.label}</dt>
                    <dd className="flex gap-1">
                      {keyLabels(s.keys).map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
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
