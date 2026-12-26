import { cn } from "cn";
import { Mic } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "./button";

/** The middle bars move most, as in a voice. */
const BARS = [0.5, 1, 0.8, 0.4];

/** Starts and stops dictation. While it listens it's filled, with bars that follow your voice. */
function MicButton({
  phase,
  level,
  className,
  ...props
}: Omit<ComponentProps<typeof Button>, "variant" | "size" | "type"> & {
  phase: "off" | "starting" | "listening" | "finishing";
  /** How loud it is, 0 to 1. */
  level: number;
}) {
  const on = phase !== "off";
  return (
    <Button
      type="button"
      data-slot="mic-button"
      variant={on ? "default" : "ghost"}
      size="send"
      aria-pressed={on}
      aria-label={on ? "Stop dictating" : "Dictate"}
      className={cn(!on && "text-fg-3", className)}
      {...props}
    >
      {on ? (
        <span
          aria-hidden="true"
          className={cn("flex h-4 items-center gap-0.5", phase !== "listening" && "animate-pulse")}
        >
          {BARS.map((reach) => (
            <span
              key={reach}
              className="w-0.5 rounded-full bg-current transition-[height] duration-100"
              style={{ height: `${20 + 80 * level * reach}%` }}
            />
          ))}
        </span>
      ) : (
        <Mic className="size-4" strokeWidth={1.75} />
      )}
    </Button>
  );
}

export { MicButton };
