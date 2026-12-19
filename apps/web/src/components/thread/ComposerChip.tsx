import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** A composer setting under the input: repo, agent or permission mode. */
export function ComposerChip({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <Button variant="quiet" size="chip">
      <span className="flex [&_svg]:size-3.25">{icon}</span>
      {label}
      <ChevronDown aria-hidden="true" className="size-2.75 opacity-70" strokeWidth={2} />
    </Button>
  );
}
