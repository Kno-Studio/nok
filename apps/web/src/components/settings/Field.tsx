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
    <div className="flex items-start justify-between gap-8 py-2">
      <div className="flex min-w-0 flex-col">
        <span className="text-sm text-fg">{label}</span>
        {hint && <span className="text-sm text-fg-3">{hint}</span>}
      </div>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </div>
  );
}
