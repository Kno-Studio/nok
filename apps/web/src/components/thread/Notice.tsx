import type { ReactNode } from "react";

/** A flat notice row with a 2px ink bar on the left. No box, no outline. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="border-l-2 border-ink py-1 pl-3 text-note text-fg-2">
      {children}
    </p>
  );
}
