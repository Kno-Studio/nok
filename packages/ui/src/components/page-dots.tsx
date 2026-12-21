import { cn } from "cn";

export interface PageDot {
  id: string;
  label: string;
  /** Something on that page wants a look. */
  attention?: boolean;
}

/** One dot per page; the current one is a pill. */
function PageDots({
  label,
  pages,
  current,
  onSelect,
}: {
  label: string;
  pages: PageDot[];
  current: string;
  onSelect: (id: string) => void;
}) {
  return (
    <nav aria-label={label} className="flex min-w-0 items-center">
      {pages.map((page) => (
        <button
          key={page.id}
          type="button"
          title={page.label}
          aria-label={page.attention ? `${page.label}, needs attention` : page.label}
          aria-current={page.id === current ? "page" : undefined}
          onClick={() => onSelect(page.id)}
          className="group/dot flex h-control items-center px-1 outline-none"
        >
          <span
            className={cn(
              "h-1.5 rounded-full transition-[width,background-color] group-hover/dot:bg-fg-2 group-focus-visible/dot:bg-fg-2",
              page.id === current
                ? "w-4 bg-fg"
                : page.attention
                  ? "w-1.5 bg-fg"
                  : "w-1.5 bg-line-strong",
            )}
          />
        </button>
      ))}
    </nav>
  );
}

export { PageDots };
