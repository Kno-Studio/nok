import type { SceneName } from "../lib/ascii-scenes";
import { AsciiField } from "./ascii-field";
import { DropdownMenuRadioItem } from "./dropdown-menu";

/** A moving scene to pick in a menu, drawn small above its name. */
function SceneItem({ scene, label }: { scene: SceneName; label: string }) {
  return (
    <DropdownMenuRadioItem
      value={scene}
      className="group/scene h-auto! flex-col items-stretch gap-1 p-1 text-xs text-fg-2 data-checked:text-fg [&_[data-slot=dropdown-menu-radio-item-indicator]]:hidden"
    >
      <span
        aria-hidden="true"
        className="relative h-14 w-22 shrink-0 overflow-hidden rounded-control border border-line bg-canvas group-data-checked/scene:border-fg"
      >
        <AsciiField scene={scene} small className="text-fg-2" />
      </span>
      <span className="text-center">{label}</span>
    </DropdownMenuRadioItem>
  );
}

export { SceneItem };
