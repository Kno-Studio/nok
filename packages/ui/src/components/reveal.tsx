import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
import { cn } from "cn";
import type { ReactNode } from "react";

/**
 * Slides its content open and shut. The control that toggles it lives elsewhere and carries
 * `aria-expanded`. Content is only mounted while it shows, and doesn't slide when it starts open.
 */
function Reveal({
  open,
  className,
  children,
}: {
  open: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <CollapsiblePrimitive.Root open={open} data-slot="reveal">
      <CollapsiblePrimitive.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-out data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0">
        <div className={cn("flex flex-col", className)}>{children}</div>
      </CollapsiblePrimitive.Panel>
    </CollapsiblePrimitive.Root>
  );
}

export { Reveal };
