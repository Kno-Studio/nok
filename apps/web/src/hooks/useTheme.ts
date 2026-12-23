import { useEffect } from "react";
import { useAppearance } from "@/state/appearance";
import { useUi } from "@/state/ui";

/** "system" leaves <html> alone so the CSS follows prefers-color-scheme. */
export function useTheme() {
  const theme = useUi((s) => s.theme);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("light", theme === "light");
    root.classList.toggle("dark", theme === "dark");
  }, [theme]);
  const palette = useAppearance((a) => a.palette);
  useEffect(() => {
    document.documentElement.dataset.palette = palette;
  }, [palette]);
}
