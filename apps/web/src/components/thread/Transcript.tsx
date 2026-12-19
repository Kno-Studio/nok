import type { ApprovalDecision } from "@nok/contracts";
import { useLayoutEffect, useRef } from "react";
import type { TranscriptItem } from "@/lib/thread-store";
import { ApprovalRow } from "./ApprovalRow";
import { Markdown } from "./Markdown";
import { Notice } from "./Notice";
import { ToolRow } from "./ToolRow";

/** The conversation: your messages, Claude's replies as they stream, and flat tool rows. */
interface TranscriptProps {
  items: TranscriptItem[];
  repoName?: string;
  repoPath?: string;
  onAnswer: (approvalId: string, decision: ApprovalDecision) => void;
}

export function Transcript({ items, repoName, repoPath, onAnswer }: TranscriptProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  // Follow new output while the reader is at the bottom; leave them alone if they scrolled up.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run whenever items change.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [items]);

  return (
    <div
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget;
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
      }}
      className="flex min-h-0 flex-1 justify-center overflow-y-auto px-10 pt-5 pb-4"
    >
      <div className="flex w-full max-w-155 flex-col gap-5.5" aria-live="polite">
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
                    <ToolRow key={call.id} call={call} repoPath={repoPath} />
                  ))}
                </div>
              );
            case "approval":
              return (
                <ApprovalRow
                  key={key}
                  approval={item.approval}
                  repoName={repoName}
                  repoPath={repoPath}
                  onAnswer={onAnswer}
                />
              );
            case "error":
              return (
                <Notice key={key} tone="danger">
                  {item.message}
                </Notice>
              );
            default:
              return null;
          }
        })}
      </div>
    </div>
  );
}
