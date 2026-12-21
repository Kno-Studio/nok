import { cn } from "cn";
import { CircleAlert, Info } from "lucide-react";
import type * as React from "react";

const tones = {
  info: "rounded-panel bg-raised px-3 py-2 text-sm text-fg-2",
  danger: "rounded-panel bg-del-bg px-3 py-2 text-sm text-danger",
  /** Something that happened, for the record: a centred line of small text. */
  quiet: "py-1 text-center text-xs text-fg-3",
};

/** A notice on a soft block, red for errors. Actions sit on their own line under the text. */
function NoticeRow({
  tone = "info",
  actions,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  tone?: keyof typeof tones;
  actions?: React.ReactNode;
}) {
  const Icon = tone === "danger" ? CircleAlert : Info;
  return (
    <div
      data-slot="notice-row"
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex gap-2", tones[tone], className)}
      {...props}
    >
      {tone !== "quiet" && (
        <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="min-w-0 break-words">{children}</div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export { NoticeRow };
