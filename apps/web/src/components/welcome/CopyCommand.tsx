import { Button } from "@nok/ui/components/button";
import { Copy, Play } from "lucide-react";
import { copyText } from "@/lib/copy";
import { runCommand } from "@/state/command-run";

interface CopyCommandProps {
  /** What it does, such as “Install Codex”. */
  title: string;
  command: string;
  /** Looks at the problem again once it ran. The agents are checked by default. */
  onDone?: () => void;
}

/** A terminal command to run here, or to copy. Nok runs it only when asked to. */
export function CopyCommand({ title, command, onDone }: CopyCommandProps) {
  return (
    <span className="flex min-w-0 items-center gap-1">
      <code className="min-w-0 truncate font-mono text-xs text-fg-2" title={command}>
        {command}
      </code>
      <Button
        variant="ghost"
        size="icon-sm"
        title="Run in a terminal"
        aria-label={`Run ${command}`}
        onClick={() => void runCommand(title, command, onDone)}
      >
        <Play className="size-3.5" strokeWidth={1.75} />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        title="Copy"
        aria-label={`Copy ${command}`}
        onClick={() => void copyText(command, "Command")}
      >
        <Copy className="size-3.5" strokeWidth={1.75} />
      </Button>
    </span>
  );
}
