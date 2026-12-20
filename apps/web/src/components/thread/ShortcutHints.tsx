import { Kbd } from "@/components/ui/kbd";

const hints = [
  { keys: "⌘N", label: "New thread" },
  { keys: "⌘J", label: "Workbench" },
  { keys: "⌘B", label: "Sidebar" },
] as const;

export function ShortcutHints() {
  return (
    <div className="flex h-12 items-center justify-center gap-4.5 text-xs text-fg-subtle">
      {hints.map((hint) => (
        <span key={hint.keys} className="inline-flex items-center gap-1.5">
          <Kbd>{hint.keys}</Kbd> {hint.label}
        </span>
      ))}
    </div>
  );
}
