import { cn } from "cn";
import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
  type WheelEvent,
} from "react";
import { DIAL, flick, lineAt, lineWidth, visibleLines } from "../lib/dial";

export interface DialMessage {
  id: string;
  title: string;
  preview: string;
}

/**
 * A dial with a line per message, the one being read in the middle. Scroll or drag it to turn,
 * flick it to spin, click a line to go there; it always settles on a message.
 * `position` and `onTurn` are message numbers, with fractions in between.
 */
function MessageDial({
  label,
  messages,
  position,
  onTurn,
  className,
}: {
  label: string;
  messages: DialMessage[];
  position: number;
  onTurn: (position: number) => void;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const settle = useRef(0);
  const drag = useRef<{ y: number; at: number; moved: boolean; speed: number } | null>(null);
  const [turning, setTurning] = useState<number | null>(null);
  const [pointer, setPointer] = useState<number | null>(null);

  const last = messages.length - 1;
  const at = turning ?? position;
  // Read by handlers and frames that outlive the render they were made in.
  const live = useRef(at);
  live.current = at;

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      clearTimeout(settle.current);
    },
    [],
  );

  const stop = () => {
    cancelAnimationFrame(frame.current);
    clearTimeout(settle.current);
  };

  const turn = (to: number) => {
    const next = Math.max(0, Math.min(last, to));
    live.current = next;
    setTurning(next);
    onTurn(next);
  };

  const spinTo = (target: number) => {
    stop();
    const from = live.current;
    const to = Math.max(0, Math.min(last, Math.round(target)));
    const done = () => {
      turn(to);
      setTurning(null);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return done();
    const duration = Math.min(600, 180 + Math.abs(to - from) * 40);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      if (t === 1) return done();
      turn(from + (to - from) * (1 - (1 - t) ** 3));
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  const fromCenter = (e: PointerEvent) => {
    const box = root.current?.getBoundingClientRect();
    return box ? e.clientY - box.top - box.height / 2 : 0;
  };

  const onPointerMove = (e: PointerEvent) => {
    setPointer(fromCenter(e));
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.abs(dy) < 4) return;
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const lines = -dy / DIAL.pitch;
    const elapsed = Math.max(1, e.timeStamp - d.at);
    // Smoothed, so one jittery event at the end doesn't throw it.
    d.speed = 0.6 * d.speed + 0.4 * (lines / elapsed);
    d.y = e.clientY;
    d.at = e.timeStamp;
    turn(live.current + lines);
  };

  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      // The lines slide on under a still pointer; previewing those would only distract.
      setPointer(null);
      return spinTo(lineAt(live.current, fromCenter(e)));
    }
    const rested = e.timeStamp - d.at > 80;
    spinTo(live.current + (rested ? 0 : flick(d.speed)));
  };

  const onWheel = (e: WheelEvent) => {
    stop();
    turn(live.current + e.deltaY / DIAL.wheel);
    settle.current = window.setTimeout(() => spinTo(live.current), 140);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const to = {
      ArrowUp: Math.round(live.current) - 1,
      ArrowDown: Math.round(live.current) + 1,
      Home: 0,
      End: last,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    spinTo(to);
  };

  const hovered = pointer === null ? null : lineAt(at, pointer);
  const picked = turning !== null || hovered === null ? Math.round(at) : hovered;
  const shown = turning !== null || (hovered !== null && hovered >= 0 && hovered <= last);
  const message = messages[Math.max(0, Math.min(last, picked))];

  return (
    <div className={cn("group/dial h-52 w-8", className)}>
      <div
        ref={root}
        role="slider"
        tabIndex={0}
        data-slot="message-dial"
        aria-label={label}
        aria-orientation="vertical"
        aria-valuemin={1}
        aria-valuemax={messages.length}
        aria-valuenow={Math.round(at) + 1}
        aria-valuetext={messages[Math.round(at)]?.title}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          stop();
          drag.current = { y: e.clientY, at: e.timeStamp, moved: false, speed: 0 };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
          spinTo(live.current);
        }}
        onPointerLeave={() => {
          setPointer(null);
          if (drag.current && !drag.current.moved) drag.current = null;
        }}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
        className="relative size-full cursor-grab touch-none rounded-row outline-none select-none focus-visible:bg-hover active:cursor-grabbing"
      >
        {visibleLines(at, messages.length).map((i) => {
          const offset = i - at;
          return (
            <span
              key={messages[i]?.id}
              aria-hidden="true"
              className={cn(
                "absolute left-1 h-0.5 -translate-y-1/2 rounded-full",
                Math.abs(offset) < 0.5 || (shown && i === picked) ? "bg-fg" : "bg-fg-4",
              )}
              style={{
                top: DIAL.height / 2 + offset * DIAL.pitch,
                width: lineWidth(offset, pointer === null ? null : pointer / DIAL.pitch - offset),
                opacity: 1 - (Math.abs(offset) / (DIAL.reach + 1)) ** 2,
              }}
            />
          );
        })}
      </div>
      {shown && message && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-full z-20 ml-2 flex w-80 -translate-y-1/2 animate-in flex-col gap-1 rounded-panel glass p-3 text-sm shadow-float duration-150 fade-in-0"
          style={{ top: DIAL.height / 2 + (picked - at) * DIAL.pitch }}
        >
          <p className="truncate font-semibold text-fg">{message.title}</p>
          <p className="line-clamp-3 text-fg-3">{message.preview}</p>
        </div>
      )}
    </div>
  );
}

export { MessageDial };
