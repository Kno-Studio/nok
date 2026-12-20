import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Kbd } from "@/components/ui/kbd";
import { ComposerChip } from "./ComposerChip";

interface ComposerOptionsProps {
  /** The space's repo chip. */
  repoChip?: ReactNode;
  /** The Worktree toggle. */
  threadModeChip?: ReactNode;
  /** The agent and model picker. */
  agentChip?: ReactNode;
  modeLabel: string;
  /** The "↵ to send" hint, shown on the start screen. */
  sendHint?: boolean;
}

/** The line under the composer: repo, agent and mode chips, and the send hint. */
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
        <ComposerChip icon={<ShieldCheck strokeWidth={1.75} />} label={modeLabel} />
      </div>
      {sendHint && (
        <span className="inline-flex items-center gap-1.5 text-xs text-fg-subtle">
          <Kbd>↵</Kbd> to send
        </span>
      )}
    </div>
  );
}
