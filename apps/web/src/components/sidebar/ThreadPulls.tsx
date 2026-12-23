import type { ThreadState } from "@nok/client-runtime";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@nok/ui/components/hover-card";
import { PullMark } from "@nok/ui/components/pull-mark";
import { useMemo } from "react";
import { PullList } from "@/components/workbench/pulls/PullList";
import { overallState, threadPulls } from "@/lib/pulls";
import { useSpacePulls } from "@/state/pulls";

/** How many pull requests a thread has and where they stand; hovering lists them. */
export function ThreadPulls({ thread }: { thread: ThreadState }) {
  const all = useSpacePulls(thread.spaceId);
  const pulls = useMemo(() => threadPulls(thread, all), [thread, all]);
  if (pulls.length === 0) return null;
  return (
    <HoverCard>
      <HoverCardTrigger
        delay={200}
        closeDelay={150}
        render={<span className="flex shrink-0 items-center gap-1 font-mono text-xs text-fg-3" />}
      >
        <PullMark state={overallState(pulls)} />
        {pulls.length > 1 && pulls.length}
      </HoverCardTrigger>
      {/* React sends the card's events up through the row it belongs to, which would open the thread. */}
      <HoverCardContent
        side="right"
        align="start"
        className="flex max-h-96 w-80 flex-col overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
      >
        <PullList pulls={pulls} />
      </HoverCardContent>
    </HoverCard>
  );
}
