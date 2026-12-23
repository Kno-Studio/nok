import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cn } from "cn";
import { X } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  use,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { prefersCalm } from "../lib/motion";

/** False until the strip's first tabs are in, so only later ones slide in. */
const Settled = createContext<RefObject<boolean>>({ current: false });

/** Slides a tab's room open or shut, so the ones after it move instead of jumping. */
function slide(el: HTMLElement, direction: "in" | "out") {
  const gap = getComputedStyle(el.parentElement ?? el).columnGap;
  const shut = { width: "0", marginRight: `-${gap}`, opacity: 0, overflow: "clip" };
  const open = { width: `${el.offsetWidth}px`, marginRight: "0", opacity: 1, overflow: "clip" };
  return el.animate(direction === "in" ? [shut, open] : [open, shut], {
    duration: prefersCalm() ? 0 : 140,
    easing: "ease-out",
    fill: "forwards",
  });
}

const show = (tab: Element) => tab.scrollIntoView({ block: "nearest", inline: "nearest" });

/** A row of closable tabs, inside `Tabs`. Scrolls sideways when full and keeps `active` in view. */
function TabStrip({
  active,
  className,
  ...props
}: ComponentProps<typeof TabsPrimitive.List> & { active: string | null }) {
  const list = useRef<HTMLDivElement>(null);
  const settled = useRef(false);
  useEffect(() => {
    settled.current = true;
  }, []);
  useEffect(() => {
    if (active === null) return;
    const tab = list.current?.querySelector("[data-slot=closable-tab]:has([aria-selected=true])");
    if (tab) show(tab);
  }, [active]);
  return (
    <Settled value={settled}>
      <TabsPrimitive.List
        ref={list}
        data-slot="tab-strip"
        className={cn(
          "flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]",
          className,
        )}
        {...props}
      />
    </Settled>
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
  /** The press that may turn into a drag. */
  onPointerDown?: (e: PointerEvent<HTMLElement>) => void;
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
  onPointerDown,
}: ClosableTabProps) {
  const tab = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const settled = use(Settled);
  useLayoutEffect(() => {
    const el = tab.current;
    if (!el || !settled.current) return;
    const entering = slide(el, "in");
    entering.finished.then(
      () => {
        entering.cancel();
        // The strip looked for it while it had no width.
        if (el.querySelector("[aria-selected=true]")) show(el);
      },
      () => {},
    );
    return () => entering.cancel();
  }, [settled]);

  const close = () => {
    if (!tab.current || closing.current) return;
    closing.current = true;
    slide(tab.current, "out").finished.then(onClose, onClose);
  };

  return (
    <div ref={tab} data-slot="closable-tab" className="group relative shrink-0">
      <TabsPrimitive.Tab
        value={value}
        title={title}
        onDoubleClick={onDoubleClick}
        onPointerDown={onPointerDown}
        onAuxClick={(e) => {
          if (e.button === 1) close();
        }}
        onKeyDown={(e) => {
          if (e.key === "Delete" || e.key === "Backspace") close();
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
        onClick={close}
        className="absolute inset-y-0 right-1 my-auto flex size-5 items-center justify-center rounded-control text-fg-3 opacity-0 transition-opacity group-hover:opacity-100 group-has-data-active:opacity-100 hover:bg-selected hover:text-fg"
      >
        <X className="size-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
}

export { ClosableTab, TabStrip };
