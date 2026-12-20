import type { CSSProperties } from "react";

/** Pierre's diff and file views, mapped onto Nok tokens. Shared so both read the same. */
export const DIFFS_STYLE = {
  "--diffs-font-family": "var(--font-mono)",
  "--diffs-font-size": "12px",
  "--diffs-header-font-family": "var(--font-sans)",
  "--diffs-bg-addition-override": "var(--nok-add-bg)",
  "--diffs-bg-deletion-override": "var(--nok-del-bg)",
  "--diffs-addition-color-override": "var(--nok-add-fg)",
  "--diffs-deletion-color-override": "var(--nok-del-fg)",
  "--diffs-light-bg": "var(--nok-raised)",
  "--diffs-dark-bg": "var(--nok-raised)",
  "--diffs-bg-context-override": "var(--nok-raised)",
  "--diffs-bg-context-gutter-override": "var(--nok-raised)",
  "--diffs-bg-buffer-override": "var(--nok-raised)",
  "--diffs-bg-separator-override": "var(--nok-inset)",
  "--diffs-bg-selection-override": "var(--nok-selected)",
  "--diffs-bg-selection-number-override": "var(--nok-selected)",
} as CSSProperties;
