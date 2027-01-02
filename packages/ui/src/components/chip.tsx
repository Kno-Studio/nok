import { X } from "lucide-react";
import type { ReactNode } from "react";

/** Something small that goes with a message, and can carry a remove button. */
export function Chip({
  icon,
  title,
  removeLabel,
  onRemove,
  children,
}: {
  icon?: ReactNode;
  title?: string;
  removeLabel?: string;
  onRemove?: () => void;
  children: ReactNode;
}) {
  return (
    <span
      title={title}
      className="inline-flex h-row max-w-64 items-center gap-1.5 rounded-control border border-line bg-inset px-2 text-sm text-fg-2 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-fg-3"
    >
      {icon}
      <span className="truncate">{children}</span>
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={onRemove}
          className="-mr-1 flex size-5 shrink-0 items-center justify-center rounded-control text-fg-3 outline-none hover:text-fg focus-visible:outline-2 focus-visible:outline-ink"
        >
          <X className="size-3" strokeWidth={2.5} />
        </button>
      )}
    </span>
  );
}
