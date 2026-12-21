import { cn } from "cn";
import type { ReactNode } from "react";

/** A shell command after its prompt, whole and wrapped, with its output under it if there is any. */
function CommandBlock({
  command,
  output,
  className,
}: {
  command: string;
  output?: ReactNode;
  className?: string;
}) {
  return (
    <pre
      data-slot="command-block"
      className={cn(
        "max-h-80 overflow-auto rounded-row bg-inset px-3 py-2 font-mono text-xs whitespace-pre-wrap",
        className,
      )}
    >
      <span className="flex">
        <span aria-hidden="true" className="w-4 shrink-0 text-tint-run select-none">
          $
        </span>
        <span className="min-w-0 break-words text-fg">{command}</span>
      </span>
      {output && <span className="mt-2 block break-words text-fg-3">{output}</span>}
    </pre>
  );
}

export { CommandBlock };
