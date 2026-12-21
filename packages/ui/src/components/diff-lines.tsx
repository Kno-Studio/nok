import { cn } from "cn";

/** Removed, added and kept lines of an edit, on the inset surface. */
function DiffLines({
  lines,
  className,
}: {
  lines: [sign: "+" | "-" | " ", line: string][];
  className?: string;
}) {
  return (
    <pre
      data-slot="diff-lines"
      className={cn(
        "max-h-80 overflow-auto rounded-row bg-inset py-2 font-mono text-xs",
        className,
      )}
    >
      {lines.map(([sign, line], i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional.
          key={i}
          className={cn(
            "flex px-3 whitespace-pre-wrap",
            sign === "+" && "bg-add-bg text-add-fg",
            sign === "-" && "bg-del-bg text-del-fg",
            sign === " " && "text-fg-3",
          )}
        >
          <span aria-hidden="true" className="w-4 shrink-0 opacity-70 select-none">
            {sign === "-" ? "−" : sign}
          </span>
          {sign !== " " && (
            <span className="sr-only">{sign === "+" ? "added: " : "removed: "}</span>
          )}
          <span className="min-w-0 break-words">{line}</span>
        </div>
      ))}
    </pre>
  );
}

export { DiffLines };
