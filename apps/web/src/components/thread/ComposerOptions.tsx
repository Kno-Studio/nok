import { CircleDot, Folder, ShieldCheck } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import { ComposerChip } from "./ComposerChip";

interface ComposerOptionsProps {
  repoLabel: string;
  agentLabel: string;
  modeLabel: string;
}

/** The line under the composer: repo, agent and mode chips, and the send hint. */
export function ComposerOptions({ repoLabel, agentLabel, modeLabel }: ComposerOptionsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1.5 pt-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <ComposerChip icon={<Folder strokeWidth={1.75} />} label={repoLabel} />
        <ComposerChip icon={<CircleDot strokeWidth={1.75} />} label={agentLabel} />
        <ComposerChip icon={<ShieldCheck strokeWidth={1.75} />} label={modeLabel} />
      </div>
      <span className="inline-flex items-center gap-1.5 text-xs text-fg-subtle">
        <Kbd>↵</Kbd> to send
      </span>
    </div>
  );
}
