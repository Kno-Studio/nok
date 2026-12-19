import { cn } from "cn";
import type { ReactNode } from "react";

/** A flat notice row with a 2px bar on the left: ink for information, red for errors. */
export function Notice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "danger";
}) {
  return (
    <p
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "border-l-2 py-1 pl-3 text-note",
        tone === "danger" ? "border-danger text-danger" : "border-ink text-fg-2",
      )}
    >
      {children}
    </p>
  );
}
