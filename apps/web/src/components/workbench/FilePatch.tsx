import { PatchDiff } from "@pierre/diffs/react";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { DIFFS_STYLE } from "./diffs-style";

export function FilePatch({ patch }: { patch: string }) {
  const theme = useResolvedTheme();
  return (
    <PatchDiff
      patch={patch}
      disableWorkerPool
      style={DIFFS_STYLE}
      options={{
        diffStyle: "unified",
        disableFileHeader: true,
        overflow: "scroll",
        themeType: theme,
        hunkSeparators: "line-info-basic",
        lineDiffType: "word",
        diffIndicators: "classic",
      }}
    />
  );
}
