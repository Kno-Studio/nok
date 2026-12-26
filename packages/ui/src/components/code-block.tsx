import type { ReactNode } from "react";

/** Code in a reply, with what can be done with it in the corner. */
function CodeBlock({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  return (
    <div data-slot="code-block" className="flex items-start rounded-row bg-block">
      <pre className="min-w-0 flex-1 overflow-x-auto px-3 py-2 font-mono text-xs">{children}</pre>
      {actions && <div className="flex shrink-0 p-0.5">{actions}</div>}
    </div>
  );
}

export { CodeBlock };
