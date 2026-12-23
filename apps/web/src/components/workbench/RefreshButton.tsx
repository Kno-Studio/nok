import { Button } from "@nok/ui/components/button";
import { cn } from "cn";
import { RefreshCw } from "lucide-react";

export function RefreshButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <Button
      variant="quiet"
      size="icon-sm"
      aria-label="Refresh"
      title="Refresh"
      disabled={loading}
      onClick={onClick}
    >
      <RefreshCw className={cn("size-3.5", loading && "animate-spin")} strokeWidth={1.75} />
    </Button>
  );
}
