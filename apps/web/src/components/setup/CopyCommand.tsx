import { Button } from "@nok/ui/components/button";
import { toast } from "@nok/ui/components/sonner";
import { Copy } from "lucide-react";

/** A terminal command with a button that copies it. Nok never runs it itself. */
export function CopyCommand({ command }: { command: string }) {
  const copy = () =>
    navigator.clipboard.writeText(command).then(
      () => toast("Command copied"),
      () => toast("Couldn't copy the command"),
    );
  return (
    <span className="flex min-w-0 items-center gap-1">
      <code className="min-w-0 truncate font-mono text-xs text-fg-2">{command}</code>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Copy ${command}`}
        onClick={() => void copy()}
      >
        <Copy className="size-3.5" strokeWidth={1.75} />
      </Button>
    </span>
  );
}
