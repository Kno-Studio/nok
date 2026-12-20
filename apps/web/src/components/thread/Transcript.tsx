import type { ApprovalDecision, PlanStep } from "@nok/contracts";
import { ArrowDown } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { TranscriptItem } from "@/lib/thread-store";
import { age } from "@/lib/time";
import type { RepoScope } from "@/lib/tool-summary";
import { ApprovalRow } from "./ApprovalRow";
import { Markdown } from "./Markdown";
import { Notice } from "./Notice";
import { PlanBlock } from "./PlanBlock";
import { ToolRow } from "./ToolRow";

interface TranscriptProps {
  items: TranscriptItem[];
  plan?: PlanStep[] | null;
  repos?: RepoScope;
  onAnswer: (approvalId: string, decision: ApprovalDecision) => void;
}

export function Transcript({ items, plan = null, repos, onAnswer }: TranscriptProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [behind, setBehind] = useState(false);

  // Follow new output while the reader is at the bottom; leave them alone if they scrolled up.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run whenever items change.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
    else if (!pinned.current) setBehind(true);
  }, [items, plan]);

  const jump = () => {
    const el = scroller.current;
    if (!el) return;
    pinned.current = true;
    setBehind(false);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
          if (pinned.current) setBehind(false);
        }}
        className="flex min-h-0 flex-1 justify-center overflow-y-auto px-10 pt-5 pb-4"
      >
        <div className="flex w-full max-w-3xl flex-col gap-5.5" aria-live="polite">
          {items.map((item, index) => {
            // Position + id: unique even if a provider reuses ids across turns. Items only append
            // (approvals leave from the end), so keys stay stable.
            const key = `${index}-${item.id}`;
            switch (item.kind) {
              case "user":
                return (
                  <div
                    key={key}
                    className="max-w-[80%] self-end rounded-panel bg-bubble px-3.5 py-2.5 text-base whitespace-pre-wrap"
                  >
                    {item.text}
                  </div>
                );
              case "assistant":
                return (
                  <div
                    key={key}
                    className="flex flex-col gap-3 text-base leading-relaxed text-fg-strong"
                  >
                    <Markdown text={item.text} />
                    {item.streaming && (
                      <span
                        aria-hidden="true"
                        className="-mt-3 inline-block h-4 w-1.5 animate-nok-pulse bg-ink"
                      />
                    )}
                  </div>
                );
              case "tools":
                return (
                  <div key={key} className="flex flex-col border-l-2 border-panel-line py-1 pl-3.5">
                    {item.calls.map((call) => (
                      <ToolRow key={call.id} call={call} repos={repos} />
                    ))}
                  </div>
                );
              case "approval":
                return (
                  <ApprovalRow
                    key={key}
                    approval={item.approval}
                    repos={repos}
                    onAnswer={onAnswer}
                  />
                );
              case "error":
                return (
                  <Notice key={key} tone="danger">
                    {item.message}
                  </Notice>
                );
              case "resumed":
                return (
                  <Notice key={key}>
                    Resumed from Claude Code · {age(item.updatedAt)} ago. Earlier messages stay in
                    Claude Code.
                  </Notice>
                );
              case "plan":
                return plan ? <PlanBlock key={key} steps={plan} /> : null;
              default:
                return null;
            }
          })}
        </div>
      </div>
      {behind && (
        <Button
          size="sm"
          onClick={jump}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full"
        >
          <ArrowDown strokeWidth={1.75} />
          Jump to latest
        </Button>
      )}
    </div>
  );
}
