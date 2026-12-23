import { File } from "@pierre/diffs/react";
import { useEffect, useRef } from "react";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { DIFFS_STYLE } from "../diffs-style";

/** Read-only, highlighted with the same Shiki themes as the diffs. */
export function TextView({ name, text, line }: { name: string; text: string; line?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const theme = useResolvedTheme();

  // The viewer renders into a shadow root after highlighting, so look for the line a few frames.
  // biome-ignore lint/correctness/useExhaustiveDependencies: new text re-renders the rows; seek again.
  useEffect(() => {
    if (!line) return;
    let frames = 0;
    let id = 0;
    const seek = () => {
      const root = host.current?.querySelector("diffs-container")?.shadowRoot ?? host.current;
      const row = root?.querySelector(`[data-line="${line}"]`);
      if (row) row.scrollIntoView({ block: "center" });
      else if (frames++ < 60) id = requestAnimationFrame(seek);
    };
    id = requestAnimationFrame(seek);
    return () => cancelAnimationFrame(id);
  }, [line, text]);

  return (
    <div ref={host} className="h-full min-h-0 overflow-auto">
      <File
        file={{ name, contents: text }}
        disableWorkerPool
        style={DIFFS_STYLE}
        selectedLines={line ? { start: line, end: line } : null}
        options={{ disableFileHeader: true, overflow: "scroll", themeType: theme }}
      />
    </div>
  );
}
