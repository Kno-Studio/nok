import type { ReactNode } from "react";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    // The control drops under its label when the pane is too narrow for both.
    <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-2 py-2">
      <div className="flex min-w-48 flex-1 flex-col">
        <span className="text-sm text-fg">{label}</span>
        {hint && <span className="text-sm text-fg-3">{hint}</span>}
      </div>
      <div className="flex max-w-full min-w-0 shrink-0 items-center gap-1">{children}</div>
    </div>
  );
}
