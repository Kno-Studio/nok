import type { ThemeName } from "@nok/tokens";
import { useSyncExternalStore } from "react";
import { useUi } from "@/state/ui";

const query = () => window.matchMedia("(prefers-color-scheme: dark)");

/** The theme actually showing: the user's choice, or the system's for "system". */
export function useResolvedTheme(): ThemeName {
  const theme = useUi((s) => s.theme);
  const systemDark = useSyncExternalStore(
    (onChange) => {
      const q = query();
      q.addEventListener("change", onChange);
      return () => q.removeEventListener("change", onChange);
    },
    () => query().matches,
  );
  if (theme === "system") return systemDark ? "dark" : "light";
  return theme;
}
