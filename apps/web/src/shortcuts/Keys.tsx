import { Kbd } from "@nok/ui/components/kbd";
import { keyLabels, type ShortcutId, shortcut } from "./registry";

/** The chips for a registered shortcut, e.g. ⌘ K. */
export function Keys({ id, className }: { id: ShortcutId; className?: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {keyLabels(shortcut(id).keys).map((k) => (
        <Kbd key={k} className={className}>
          {k}
        </Kbd>
      ))}
    </span>
  );
}
