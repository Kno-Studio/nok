import { Button } from "@nok/ui/components/button";
import { toast } from "@nok/ui/components/sonner";
import { MousePointerClick } from "lucide-react";
import { useEffect, useState } from "react";
import { browserBridge } from "@/state/browser";
import { addPointed } from "@/state/drafts";

type What = "element" | "area";

/** Lets the user show the agent something on the page, and puts it with the next message. */
export function usePointing(tab: string, draft: string) {
  const [what, setWhat] = useState<What | null>(null);
  // Leaving the tab stops it.
  useEffect(
    () => () => {
      void browserBridge()?.point(tab, null);
    },
    [tab],
  );

  const point = (next: What | null) => {
    const bridge = browserBridge();
    if (!bridge) return;
    setWhat(next);
    void bridge
      .point(tab, next)
      .then(async (found) => {
        if (!next) return;
        // Choosing an area instead ends the first one with nothing.
        setWhat((now) => (now === next ? null : now));
        if (found) await addPointed(draft, found);
      })
      .catch((e: Error) => {
        setWhat(null);
        toast(e.message);
      });
  };
  return { what, point };
}

export function PointButton({
  on,
  disabled,
  onClick,
}: {
  on: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="quiet"
      size="icon-sm"
      aria-label="Point at something for the agent"
      title="Point at something for the agent"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={on ? "bg-hover text-fg" : undefined}
    >
      <MousePointerClick className="size-4" strokeWidth={1.75} />
    </Button>
  );
}

/** What to do now, under the address while pointing. */
export function PointHint({ what, point }: { what: What; point: (what: What | null) => void }) {
  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-line py-1 pr-2 pl-3 text-sm text-fg-2">
      <span className="mr-auto truncate">
        {what === "element"
          ? "Click what you want to talk about"
          : "Drag around a part of the page"}
      </span>
      <Button variant="ghost" onClick={() => point(what === "element" ? "area" : "element")}>
        {what === "element" ? "Draw an area" : "Pick one thing"}
      </Button>
      <Button variant="ghost" onClick={() => point(null)}>
        Cancel
      </Button>
    </div>
  );
}
