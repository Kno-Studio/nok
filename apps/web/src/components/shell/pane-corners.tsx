import { createContext, type ReactNode, use, useMemo } from "react";

interface PaneCorners {
  /** At the top of the window, where a header is also the title bar. */
  top: boolean;
  /** In the window's top corners, where the pane toggles and window buttons float. */
  start: boolean;
  end: boolean;
}

const Context = createContext<PaneCorners>({ top: true, start: false, end: false });

export function Corners({ top, start, end, children }: PaneCorners & { children: ReactNode }) {
  const value = useMemo(() => ({ top, start, end }), [top, start, end]);
  return <Context value={value}>{children}</Context>;
}

export const useCorners = () => use(Context);
