import { Button } from "@nok/ui/components/button";
import { ListChecks } from "lucide-react";
import { useState } from "react";

interface PlanApprovalProps {
  onApprove: (mode: "supervised" | "auto_edit") => void;
}

/** After a Plan-mode turn: carry the plan out, or keep planning by replying. */
export function PlanApproval({ onApprove }: PlanApprovalProps) {
  const [sent, setSent] = useState(false);
  const approve = (mode: "supervised" | "auto_edit") => {
    setSent(true);
    onApprove(mode);
  };
  return (
    <fieldset className="m-0 flex min-h-row min-w-0 flex-wrap items-center gap-2 border-0 border-l-2 border-ink p-0 pl-3">
      <legend className="sr-only">Plan ready</legend>
      <ListChecks aria-hidden="true" className="size-4 shrink-0 text-ink" strokeWidth={1.75} />
      <span className="min-w-0 flex-1 text-sm text-fg-2">
        Carry out this plan, or reply to change it.
      </span>
      <span className="ml-auto inline-flex items-center gap-1">
        <Button size="xs" disabled={sent} onClick={() => approve("supervised")}>
          Approve plan
        </Button>
        <Button size="xs" variant="ghost" disabled={sent} onClick={() => approve("auto_edit")}>
          Approve with Auto-edit
        </Button>
      </span>
    </fieldset>
  );
}
