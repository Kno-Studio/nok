import { AskCard } from "@nok/ui/components/ask-card";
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
    <AskCard
      icon={ListChecks}
      title="Carry out this plan?"
      description="Or reply to change it."
      actions={
        <>
          <Button variant="soft" disabled={sent} onClick={() => approve("auto_edit")}>
            Approve with Auto-edit
          </Button>
          <Button disabled={sent} onClick={() => approve("supervised")}>
            Approve plan
          </Button>
        </>
      }
    />
  );
}
