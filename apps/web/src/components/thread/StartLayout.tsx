import type { ReactNode } from "react";
import { NokMark } from "@/components/NokMark";
import { COLUMN } from "./Transcript";

/**
 * The start screen: `children`, the input box, in the middle of the pane whatever is above or
 * below it (uneven padding makes up for the header and the options under the box). It scrolls when the window is too short for all three.
 */
export function StartLayout({
  heading,
  below,
  backdrop,
  onMark,
  children,
}: {
  heading: ReactNode;
  below?: ReactNode;
  /** Drawn behind everything. */
  backdrop?: ReactNode;
  onMark?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="relative h-full">
      {backdrop}
      <div className="relative h-full overflow-y-auto px-8">
        <div
          className={`${COLUMN} mx-auto grid min-h-full grid-rows-[1fr_auto_1fr] gap-6 pt-1 pb-4`}
        >
          <div className="flex flex-col justify-end gap-4">
            {onMark ? (
              <button
                type="button"
                aria-label="Change the scene"
                onClick={onMark}
                className="self-start transition-transform active:scale-90"
              >
                <NokMark size={28} />
              </button>
            ) : (
              <NokMark size={28} />
            )}
            {heading}
          </div>
          <div className="min-w-0">{children}</div>
          <div className="min-w-0">{below}</div>
        </div>
      </div>
    </div>
  );
}
