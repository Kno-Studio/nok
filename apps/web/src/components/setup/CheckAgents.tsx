import { Button } from "@nok/ui/components/button";
import { toast } from "@nok/ui/components/sonner";
import { useState } from "react";
import { getSession } from "@/state/session";

export function CheckAgents() {
  const [checking, setChecking] = useState(false);
  const check = () => {
    setChecking(true);
    getSession()
      .checkAgents()
      .catch((err: Error) => toast(err.message))
      .finally(() => setChecking(false));
  };
  return (
    <Button variant="ghost" disabled={checking} onClick={check}>
      {checking ? "Checking…" : "Check again"}
    </Button>
  );
}
