import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cn } from "cn";
import { X } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useRef } from "react";

/** A row of closable tabs, inside `Tabs`. Scrolls sideways when full and keeps `active` in view. */
function TabStrip({
  active,
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.List> & { active: string | null }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active === null) return;
    list.current
      ?.querySelector("[data-slot=closable-tab]:has([aria-selected=true])")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);
  return (
    <TabsPrimitive.List
      ref={list}
      data-slot="tab-strip"
      className={cn(
        "flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]",
        className,
      )}
      {...props}
    />
  );
}

interface ClosableTabProps {
  value: string;
  icon: ReactNode;
  label: string;
  /** Shown on hover, such as a file's full path. */
  title?: string;
  badge?: ReactNode;
  /** A preview, which the next file replaces: its name is in italics. */
  preview?: boolean;
  /** What it showed has ended. */
  ended?: boolean;
  onClose: () => void;
  onDoubleClick?: () => void;
}

/** Close with the ×, a middle click, or Delete while the tab has focus. */
function ClosableTab({
  value,
  icon,
  label,
  title,
  badge,
  preview = false,
  ended = false,
  onClose,
  onDoubleClick,
}: ClosableTabProps) {
  return (
    <div data-slot="closable-tab" className="group relative shrink-0">
      <TabsPrimitive.Tab
        value={value}
        title={title}
        onDoubleClick={onDoubleClick}
        onAuxClick={(e) => {
          if (e.button === 1) onClose();
        }}
        onKeyDown={(e) => {
          if (e.key === "Delete" || e.key === "Backspace") onClose();
        }}
        className="inline-flex h-row items-center gap-2 rounded-row border border-transparent pr-7 pl-2 text-sm whitespace-nowrap text-fg-3 outline-none transition-colors hover:text-fg focus-visible:border-line-strong data-active:border-line data-active:bg-hover data-active:text-fg [&_svg]:size-4 [&_svg]:shrink-0"
      >
        {icon}
        <span className={cn("max-w-40 truncate", preview && "italic", ended && "line-through")}>
          {label}
        </span>
        {badge}
      </TabsPrimitive.Tab>
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Close ${label}`}
        onClick={onClose}
        className="absolute inset-y-0 right-1 my-auto flex size-5 items-center justify-center rounded-control text-fg-3 opacity-0 transition-opacity group-hover:opacity-100 group-has-data-active:opacity-100 hover:bg-selected hover:text-fg"
      >
        <X className="size-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
}

export { ClosableTab, TabStrip };
