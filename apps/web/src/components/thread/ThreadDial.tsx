import { MessageDial } from "@nok/ui/components/message-dial";
import type { RefObject } from "react";
import { useTurnScroll } from "@/hooks/useTurnScroll";
import type { Turn } from "@/lib/turns";

/** Apart from the transcript, so following the scroll doesn't draw every message again. */
export function ThreadDial({
  turns,
  scroller,
  className,
}: {
  turns: Turn[];
  scroller: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const { position, turnTo } = useTurnScroll(scroller, turns);
  return (
    <MessageDial
      label="Messages"
      messages={turns}
      position={position}
      onTurn={turnTo}
      className={className}
    />
  );
}
