import { cn } from "cn";
import type * as React from "react";

/** Quiet centred copy for a pane with nothing in it yet; an action is optional. */
function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex h-full flex-col items-center justify-center gap-2 px-6 text-center",
        className,
      )}
    >
      {title && <p className="text-sm font-semibold text-fg">{title}</p>}
      {children && <p className="max-w-xs text-sm text-fg-3">{children}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export { EmptyState };
