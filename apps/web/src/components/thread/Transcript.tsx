import type { TranscriptItem } from "@nok/client-runtime";
import { AGENT_NAMES, type ApprovalDecision, type PlanStep } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { ArrowDown } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { AGENT_APPS } from "@/lib/agents";
import { age } from "@/lib/time";
import type { RepoScope } from "@/lib/tool-summary";
import { ApprovalRow } from "./ApprovalRow";
import { Markdown } from "./Markdown";
import { PlanBlock } from "./PlanBlock";
import { ToolCall } from "./ToolCall";

interface TranscriptProps {
  items: TranscriptItem[];
  plan?: PlanStep[] | null;
  repos?: RepoScope;
  onAnswer: (approvalId: string, decision: ApprovalDecision, always?: boolean) => void;
}

/** The thread column: fixed max width, left-aligned so it never jumps when panes open. */
export const COLUMN = "w-full max-w-3xl";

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
        className="min-h-0 flex-1 overflow-y-auto px-8 pt-4 pb-4"
      >
        <div className={`${COLUMN} mx-auto flex flex-col gap-4`} aria-live="polite">
          {items.map((item, index) => {
            // Position + id: unique even if a provider reuses ids across turns. Items only append
            // (approvals leave from the end), so keys stay stable.
            const key = `${index}-${item.id}`;
            switch (item.kind) {
              case "user":
                return (
                  <div
                    key={key}
                    className="max-w-[85%] self-end rounded-row bg-raised px-3 py-2 text-base whitespace-pre-wrap text-fg"
                  >
                    {item.text}
                  </div>
                );
              case "assistant":
                return (
                  <div key={key} className="flex flex-col gap-3 text-base text-fg">
                    <Markdown text={item.text} />
                    {item.streaming && (
                      <span
                        aria-hidden="true"
                        className="inline-block h-4 w-1.5 animate-pulse bg-ink"
                      />
                    )}
                  </div>
                );
              case "tools":
                return (
                  <div key={key} className="flex flex-col">
                    {item.calls.map((call) => (
                      <ToolCall key={call.id} call={call} repos={repos} />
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
                  <NoticeRow key={key} tone="danger">
                    {item.message}
                  </NoticeRow>
                );
              case "resumed":
                return (
                  <NoticeRow key={key}>
                    Resumed from {AGENT_APPS[item.agent]} · {age(item.updatedAt)} ago. Earlier
                    messages stay there.
                  </NoticeRow>
                );
              case "switched":
                return (
                  <NoticeRow key={key}>
                    Switched to {AGENT_NAMES[item.agent]}. It starts a new session with a summary of
                    this thread from {AGENT_NAMES[item.from]}.
                  </NoticeRow>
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
          onClick={jump}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-float"
        >
          <ArrowDown className="size-3.5" strokeWidth={1.75} />
          Jump to latest
        </Button>
      )}
    </div>
  );
}
