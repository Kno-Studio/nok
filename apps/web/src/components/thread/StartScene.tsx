import { AsciiField } from "@nok/ui/components/ascii-field";
import { cn } from "cn";
import { nextScene, useAppearance } from "@/state/appearance";
import { ui, useUi } from "@/state/ui";

/** What moves behind an empty thread. It fades out before the text, so nothing is harder to read. */
export function StartScene({ crowded }: { crowded: boolean }) {
  const scene = useAppearance((a) => a.scene);
  const knocked = useUi((s) => s.knocked);
  if (scene === "off" && !knocked) return null;
  return (
    <AsciiField
      scene={knocked || scene === "off" ? "mark" : scene}
      knocks={knocked ? 2 : 0}
      className={cn(
        "animate-in duration-700 fade-in",
        crowded
          ? "mask-[linear-gradient(black,transparent_26%)]"
          : "mask-[linear-gradient(black,transparent_28%,transparent_66%,black)]",
      )}
    />
  );
}

export function changeScene() {
  if (ui.get().knocked) ui.set({ knocked: false });
  else nextScene();
}
