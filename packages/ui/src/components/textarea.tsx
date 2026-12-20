import { cn } from "cn";
import type * as React from "react";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full resize-none rounded-control border border-line bg-surface px-2.5 py-2 text-sm text-ink transition-colors duration-150 outline-none placeholder:text-fg-placeholder focus:border-line-strong focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:border-danger",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
