import type { ThreadState, TranscriptItem } from "@nok/client-runtime";
import type { AgentQuestion, PlanStep } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { ArrowDown } from "lucide-react";
import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RepoScope } from "@/lib/tool-summary";
import { editsByTurn } from "@/lib/turn-edits";
import { proposedPlan, splitSubthreads, workByTurn } from "@/lib/turn-work";
import { turnsOf } from "@/lib/turns";
import { EditedFiles } from "./EditedFiles";
import { SubthreadRows } from "./SubthreadRows";
import { ThreadDial } from "./ThreadDial";
import { type AnswerApproval, TranscriptRow } from "./TranscriptRow";
import { TurnWorkRow } from "./TurnWorkRow";
import type { MessageActions } from "./UserMessage";

interface TranscriptProps {
  items: TranscriptItem[];
  /** Threads this one's agents started, shown in the turn that did. */
  subthreads: ThreadState[];
  plan?: PlanStep[] | null;
  repos?: RepoScope;
  /** Height of the composer floating over the bottom, which the end of the thread clears. */
  dockHeight: number;
  running: boolean;
  /** When the current turn started; null when none is running. */
  startedAt: number | null;
  /** Missing where the messages aren't the user's. */
  actions?: MessageActions;
  asking: AgentQuestion[] | null;
  onAnswer: AnswerApproval;
  onReply: (text: string) => void;
  onStop: () => void;
}

/** The thread column: fixed max width, left-aligned so it never jumps when panes open. */
export const COLUMN = "w-full max-w-3xl";

export function Transcript({
  items,
  subthreads,
  plan = null,
  repos,
  dockHeight,
  running,
  startedAt,
  actions,
  asking,
  onAnswer,
  onReply,
  onStop,
}: TranscriptProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const seen = useRef(items);
  const [behind, setBehind] = useState(false);
  const turns = useMemo(() => turnsOf(items), [items]);
  const work = useMemo(() => workByTurn(items), [items]);
  const lastMessage = items.findLastIndex((it) => it.kind === "user");
  const edits = useMemo(() => editsByTurn(items, running), [items, running]);

  // Follow new output while the reader is at the bottom; leave them alone if they scrolled up.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run whenever items change.
  useLayoutEffect(() => {
    const el = scroller.current;
    // What you just sent is always worth seeing.
    if (seen.current !== items && items.at(-1)?.kind === "user") pinned.current = true;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
    else if (!pinned.current && seen.current !== items) setBehind(true);
    seen.current = items;
  }, [items, plan, running, dockHeight]);

  // Resizing the window or a pane rewraps the text; stay at the bottom through it.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (pinned.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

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
        style={{ paddingBottom: dockHeight, scrollPaddingBottom: dockHeight }}
        className="min-h-0 flex-1 scroll-pt-8 overflow-y-auto px-8 pt-8"
      >
        <div className={`${COLUMN} mx-auto flex flex-col gap-4`} aria-live="polite">
          {items.map((item, index) => {
            // Position + id: unique even if a provider reuses ids across turns. Items only append
            // and leave from the end, so keys stay stable.
            const key = `${index}-${item.id}`;
            const files = edits.get(index);
            const all = work.get(index);
            const { work: turn, started } = splitSubthreads(all, subthreads);
            // A turn's steps are in its work row, so only a proposed plan shows where it came.
            const shown =
              item.kind === "tools" && work.size > 0
                ? { ...item, calls: item.calls.filter(proposedPlan) }
                : item;
            return (
              <Fragment key={key}>
                <TranscriptRow
                  item={shown}
                  plan={plan}
                  repos={repos}
                  actions={actions}
                  running={running}
                  latest={index === lastMessage}
                  asking={asking}
                  onAnswer={onAnswer}
                  onReply={onReply}
                  onStop={onStop}
                />
                {turn && <TurnWorkRow work={turn} startedAt={startedAt} repos={repos} />}
                {started.length > 0 && <SubthreadRows threads={started} />}
                {files && <EditedFiles files={files} repos={repos} />}
              </Fragment>
            );
          })}
        </div>
      </div>
      {turns.length > 1 && (
        <ThreadDial
          turns={turns}
          scroller={scroller}
          className="absolute inset-y-0 left-1 z-10 my-auto"
        />
      )}
      {behind && (
        <Button
          onClick={jump}
          style={{ bottom: dockHeight }}
          className="absolute left-1/2 -translate-x-1/2 rounded-full shadow-float"
        >
          <ArrowDown className="size-3.5" strokeWidth={1.75} />
          Jump to latest
        </Button>
      )}
    </div>
  );
}
