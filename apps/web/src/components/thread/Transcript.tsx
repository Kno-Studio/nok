import { useLayoutEffect, useRef } from "react";
import { InlineText } from "@/lib/inline-text";
import type { TranscriptItem } from "@/lib/thread-store";
import { Notice } from "./Notice";
import { ToolRow } from "./ToolRow";

/** The conversation: your messages, Claude's replies as they stream, and flat tool rows. */
export function Transcript({ items, repoPath }: { items: TranscriptItem[]; repoPath?: string }) {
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
        {items.map((item) => {
          switch (item.kind) {
            case "user":
              return (
                <div
                  key={item.id}
                  className="max-w-[80%] self-end rounded-panel bg-bubble px-3.5 py-2.5 text-base whitespace-pre-wrap"
                >
                  {item.text}
                </div>
              );
            case "assistant":
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 text-base leading-relaxed text-fg-strong"
                >
                  <InlineText text={item.text} />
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
                <div
                  key={item.id}
                  className="flex flex-col border-l-2 border-panel-line py-1 pl-3.5"
                >
                  {item.calls.map((call) => (
                    <ToolRow key={call.id} call={call} repoPath={repoPath} />
                  ))}
                </div>
              );
            case "error":
              return (
                <Notice key={item.id} tone="danger">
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
