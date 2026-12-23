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
  children,
}: {
  heading: ReactNode;
  below?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="h-full overflow-y-auto px-8">
      <div className={`${COLUMN} mx-auto grid min-h-full grid-rows-[1fr_auto_1fr] gap-6 pt-1 pb-4`}>
        <div className="flex flex-col justify-end gap-4">
          <NokMark size={28} />
          {heading}
        </div>
        <div className="min-w-0">{children}</div>
        <div className="min-w-0">{below}</div>
      </div>
    </div>
  );
}
