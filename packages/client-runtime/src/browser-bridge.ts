import type { BrowserCommand, BrowserLook, BrowserResult, PageElement } from "@nok/contracts";

/** What the desktop app shows in one Browser tab. */
export interface BrowserPage {
  tab: string;
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  look: BrowserLook;
  /** Why the page didn't load. */
  error: string | null;
}

export type BrowserTabNews =
  /** A page opened a window, which gets a tab of its own. */
  | {
      kind: "opened";
      tab: string;
      opener: string;
      url: string;
      byAgent: boolean;
      /** Opened with ⌘-click, so it waits its turn. */
      behind: boolean;
    }
  /** A tab's page is no more; `closed` when it closed itself, so its tab goes too. */
  | { kind: "gone"; tab: string; closed: boolean };

/** Part of the window, in the page's own pixels. */
export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PointAt = "element" | "area";

export interface Pointed extends PageElement {
  /** A JPEG of it and a little around it, in base64. */
  image: string | null;
}

export type BrowserMove = "back" | "forward" | "reload" | "stop" | "inspect";

/** The desktop app's browser. A page is a native view that floats over the app's own. */
export interface BrowserBridge {
  /** Puts a tab's page over this area; null takes it off the screen and keeps it open. */
  place(tab: string, area: Area | null): void;
  open(tab: string, url: string): Promise<void>;
  move(tab: string, move: BrowserMove): void;
  /** Tries the page on another screen, or in another theme. */
  look(tab: string, look: BrowserLook): void;
  /** Lets the user point at something on the page. Null, here or back, stops it. */
  point(tab: string, what: PointAt | null): Promise<Pointed | null>;
  close(tab: string): void;
  /** A picture of the page as it is now, as a data URL. */
  still(tab: string): Promise<string | null>;
  /** Carries out what an agent asked for. */
  run(tab: string, command: BrowserCommand): Promise<{ result: BrowserResult } | { error: string }>;
  /** Called on every change of a page. Returns an unsubscribe. */
  onPage(listener: (page: BrowserPage) => void): () => void;
  onTab(listener: (news: BrowserTabNews) => void): () => void;
}
