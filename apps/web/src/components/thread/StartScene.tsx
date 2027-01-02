import { AsciiField } from "@nok/ui/components/ascii-field";
import { nextScene, sceneOf, useAppearance } from "@/state/appearance";
import { ui, useUi } from "@/state/ui";

/** What moves behind an empty thread. It fades out before the text, so nothing is harder to read. */
export function StartScene() {
  const scene = useAppearance(sceneOf);
  const knocked = useUi((s) => s.knocked);
  if (!scene && !knocked) return null;
  return (
    <AsciiField
      scene={knocked || !scene ? "mark" : scene}
      knocks={knocked ? 2 : 0}
      className="animate-in mask-[linear-gradient(black,transparent_28%,transparent_66%,black)] duration-700 fade-in"
    />
  );
}

export function changeScene() {
  if (ui.get().knocked) ui.set({ knocked: false });
  else nextScene();
}
