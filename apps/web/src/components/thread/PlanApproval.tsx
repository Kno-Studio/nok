import { type AccessMode, PERMISSION_NAMES } from "@nok/contracts";
import { AskCard } from "@nok/ui/components/ask-card";
import { Button } from "@nok/ui/components/button";
import { ListChecks } from "lucide-react";
import { useState } from "react";

interface PlanApprovalProps {
  /** What the thread goes on with. */
  permission: AccessMode;
  onApprove: () => void;
}

/** After a turn that planned: carry the plan out, or keep planning by replying. */
export function PlanApproval({ permission, onApprove }: PlanApprovalProps) {
  const [sent, setSent] = useState(false);
  return (
    <AskCard
      icon={ListChecks}
      title="Carry out this plan?"
      description={`Continues in ${PERMISSION_NAMES[permission]}. Or reply to change the plan.`}
      actions={
        <Button
          disabled={sent}
          onClick={() => {
            setSent(true);
            onApprove();
          }}
        >
          Approve plan
        </Button>
      }
    />
  );
}
