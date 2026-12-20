import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Kbd } from "@/components/ui/kbd";
import { ComposerChip } from "./ComposerChip";

interface ComposerOptionsProps {
  repoChip?: ReactNode;
  threadModeChip?: ReactNode;
  agentChip?: ReactNode;
  modeLabel: string;
  sendHint?: boolean;
}

export function ComposerOptions({
  repoChip,
  threadModeChip,
  agentChip,
  modeLabel,
  sendHint = false,
}: ComposerOptionsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1.5 pt-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {repoChip}
        {threadModeChip}
        {agentChip}
        <ComposerChip
          icon={<ShieldCheck strokeWidth={1.75} />}
          label={modeLabel}
          hint="Asks before edits and commands. More modes come in V1."
        />
      </div>
      {sendHint && (
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-subtle">
          <Kbd>↵</Kbd> to send
        </span>
      )}
    </div>
  );
}
