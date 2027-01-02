import { z } from "zod";

/** The screens a page can be tried on, in its own pixels. `fit` fills the pane. */
export const BROWSER_SCREENS = {
  phone: { width: 390, height: 844 },
  tablet: { width: 820, height: 1180 },
  laptop: { width: 1280, height: 800 },
} as const;

export const BrowserLook = z.object({
  size: z.enum(["fit", "phone", "tablet", "laptop"]),
  /** What the page is told the user prefers. */
  theme: z.enum(["system", "light", "dark"]),
});
export type BrowserLook = z.infer<typeof BrowserLook>;

export const DEFAULT_LOOK: BrowserLook = { size: "fit", theme: "system" };

export const screenOf = ({ size }: BrowserLook) => (size === "fit" ? null : BROWSER_SCREENS[size]);
