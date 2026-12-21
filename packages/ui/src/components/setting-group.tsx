import { cn } from "cn";
import type { ReactNode } from "react";

/** Settings that belong together: a title, then rows on one surface. */
function SettingGroup({
  title,
  hint,
  action,
  children,
}: {
  title?: string;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section data-slot="setting-group" aria-label={title} className="flex flex-col gap-2">
      {(title || action) && (
        <div className="flex items-end justify-between gap-4 px-1">
          <div className="flex min-w-0 flex-col">
            {title && <h3 className="text-sm font-semibold text-fg">{title}</h3>}
            {hint && <p className="text-sm text-fg-3">{hint}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="flex flex-col divide-y divide-line overflow-hidden rounded-panel bg-group [--nok-hover:var(--nok-group-hover)] [--nok-selected:var(--nok-group-selected)]">
        {children}
      </div>
    </section>
  );
}

/** One setting: what it is on the left, its control on the right. `children` go underneath. */
function SettingRow({
  icon,
  label,
  hint,
  control,
  children,
  className,
}: {
  icon?: ReactNode;
  label: ReactNode;
  hint?: ReactNode;
  control?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div data-slot="setting-row" className={cn("flex flex-col gap-3 px-4 py-3", className)}>
      {/* The control drops under its label when there's no room for both. */}
      <div className="flex min-h-control flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-48 flex-1 items-center gap-3">
          {icon && (
            <span className="flex size-4 shrink-0 items-center text-fg-3 [&_svg]:size-4">
              {icon}
            </span>
          )}
          <div className="flex min-w-0 flex-col">
            <span className="text-sm text-fg">{label}</span>
            {hint && <span className="text-sm text-fg-3">{hint}</span>}
          </div>
        </div>
        {control && (
          <div className="flex max-w-full min-w-0 shrink-0 items-center gap-2">{control}</div>
        )}
      </div>
      {children}
    </div>
  );
}

export { SettingGroup, SettingRow };
