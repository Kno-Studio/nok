import { cn } from "cn";
import type { ReactNode } from "react";

interface SidebarRowProps {
  icon: ReactNode;
  label: string;
  trailing?: ReactNode;
  active?: boolean;
  /** space: a space in the list; nav: Search, Settings; muted: secondary actions like New space. */
  tone?: "space" | "nav" | "muted";
  onClick?: () => void;
}

/** One sidebar line: space, action or nav item. No borders; hover and active are a soft fill. */
export function SidebarRow({
  icon,
  label,
  trailing,
  active = false,
  tone = "space",
  onClick,
}: SidebarRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex min-h-8 w-full items-center gap-2.5 rounded-row px-2.5 py-1.5 text-left text-sm transition-colors duration-150 ease-out hover:bg-hover",
        tone === "muted" && "text-fg-muted",
        tone === "nav" && "text-fg-strong",
        tone === "space" && "font-medium text-fg-strong",
        active && "bg-hover font-semibold text-ink",
      )}
    >
      <span className={cn("flex [&_svg]:size-3.5", tone !== "muted" && "text-fg-muted")}>
        {icon}
      </span>
      <span className="flex-1 truncate">{label}</span>
      {trailing}
    </button>
  );
}

export function RowCount({ value }: { value: number }) {
  return <span className="font-mono text-meta text-fg-subtle">{value}</span>;
}
