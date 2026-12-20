import { PatchDiff } from "@pierre/diffs/react";
import type { CSSProperties } from "react";

/** Nok's diff colours and mono font on top of @pierre/diffs' defaults. */
const STYLE = {
  "--diffs-font-family": "var(--font-mono)",
  "--diffs-font-size": "12px",
  "--diffs-header-font-family": "var(--font-sans)",
  "--diffs-bg-addition-override": "var(--nok-add-bg)",
  "--diffs-bg-deletion-override": "var(--nok-del-bg)",
  "--diffs-addition-color-override": "var(--nok-add-fg)",
  "--diffs-deletion-color-override": "var(--nok-del-fg)",
  "--diffs-bg-context-override": "transparent",
  "--diffs-bg-separator-override": "var(--nok-code-bg)",
} as CSSProperties;

/** One file's unified diff, highlighted. */
export function FilePatch({ patch }: { patch: string }) {
  return (
    <PatchDiff
      patch={patch}
      disableWorkerPool
      style={STYLE}
      options={{
        diffStyle: "unified",
        disableFileHeader: true,
        overflow: "scroll",
        themeType: "system",
        hunkSeparators: "line-info-basic",
        lineDiffType: "word",
        diffIndicators: "classic",
      }}
    />
  );
}
