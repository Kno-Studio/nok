import { cn } from "cn";
import type * as React from "react";

/**
 * The one bar in Nok: a 2px rule on the left, ink for notices and approvals, red for errors.
 * Actions sit on their own line under the text.
 */
function NoticeRow({
  tone = "info",
  actions,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  tone?: "info" | "strong" | "danger";
  actions?: React.ReactNode;
}) {
  return (
    <div
      data-slot="notice-row"
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex flex-col gap-2 border-l-2 py-1 pl-3 text-sm",
        tone === "danger" ? "border-danger text-danger" : "border-ink text-fg-2",
        className,
      )}
      {...props}
    >
      <div className="min-w-0">{children}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export { NoticeRow };
