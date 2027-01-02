/** Type scale: 12 / 13 / 14 / 16 / 20, each with a fixed line height. 13 is body text. */
export const type = {
  /** Pictures made of characters, drawn small. Never for reading. */
  speck: { size: 5, line: 7 },
  xs: { size: 12, line: 16 },
  sm: { size: 13, line: 20 },
  base: { size: 14, line: 22 },
  lg: { size: 16, line: 24 },
  xl: { size: 20, line: 28 },
} as const;

export const weights = { normal: 400, semibold: 600 } as const;

export const fonts = {
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  mono: '"Geist Mono", ui-monospace, "SF Mono", Menlo, monospace',
} as const;

export const blur = { glass: 16 } as const;

export const radius = { control: 6, row: 8, panel: 10, composer: 16, full: 9999 } as const;

/** Fixed sizes for repeated controls, usable as h-*, w-*, size-*. */
export const sizes = { control: 26, row: 28, send: 34, header: 44 } as const;

/**
 * macOS window buttons drawn over the app's own header (see `apps/desktop/src/window.ts`).
 * `width` is the space they take from the window's left edge.
 */
export const windowButtons = { left: 16, size: 14, width: 72 } as const;

/** Durations in ms; one ease-out curve for everything. Transform and opacity only, plus the
 * width of a side pane: its content keeps a fixed width, so nothing inside it reflows. */
export const motion = {
  fast: 120,
  base: 160,
  slow: 200,
  ease: "cubic-bezier(0.2, 0, 0, 1)",
} as const;
