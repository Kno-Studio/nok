import { cn } from "cn";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { type Tint, tintBlock } from "./tint";

/**
 * The agent is waiting on you. Top to bottom: what it asks, exactly what would happen, and the
 * answers, with the main one last on the right.
 */
function AskCard({
  icon: Icon,
  tint,
  title,
  description,
  aside,
  options,
  actions,
  className,
  children,
  ...props
}: Omit<ComponentProps<"fieldset">, "title"> & {
  icon: LucideIcon;
  tint?: Tint;
  title: string;
  description?: ReactNode;
  /** Beside the title, such as line counts. */
  aside?: ReactNode;
  /** Quieter answers, on the left. */
  options?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <fieldset
      data-slot="ask-card"
      className={cn(
        "m-0 flex min-w-0 flex-col gap-3 rounded-panel border border-line bg-raised p-3",
        className,
      )}
      {...props}
    >
      <legend className="sr-only">{title}</legend>
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-row",
            tint ? tintBlock[tint] : "bg-ink text-on-ink",
          )}
        >
          <Icon aria-hidden="true" className="size-4" strokeWidth={1.75} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span aria-hidden="true" className="truncate text-sm font-semibold text-fg">
            {title}
          </span>
          {description && <span className="truncate text-sm text-fg-3">{description}</span>}
        </div>
        {aside}
      </div>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        {options}
        <span className="ml-auto flex items-center gap-2">{actions}</span>
      </div>
    </fieldset>
  );
}

export { AskCard };
