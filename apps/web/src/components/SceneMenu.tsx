import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { SceneItem } from "@nok/ui/components/scene-item";
import { ChevronDown } from "lucide-react";
import type { ReactElement } from "react";
import {
  MOVING_SCENES,
  type StartScene,
  sceneOf,
  setAppearance,
  THEME_SCENES,
  useAppearance,
} from "@/state/appearance";
import { ui } from "@/state/ui";

/** Picks what moves behind a new thread. It stays open, so you can try a few. */
export function SceneMenu({ trigger }: { trigger: ReactElement }) {
  const scene = useAppearance((a) => a.scene);
  const palette = useAppearance((a) => a.palette);
  const themed = MOVING_SCENES.find(({ id }) => id === THEME_SCENES[palette])?.label;
  const shown = useAppearance(sceneOf);
  const pick = (next: StartScene) => {
    ui.set({ knocked: false });
    setAppearance({ scene: next });
  };
  const now = MOVING_SCENES.find(({ id }) => id === shown)?.label ?? "off";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} aria-label={`Animation: ${now}`}>
        {shown ? now : "Animation off"}
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto">
        <DropdownMenuRadioGroup value={scene} onValueChange={pick}>
          <DropdownMenuRadioItem value="theme">Match the theme ({themed})</DropdownMenuRadioItem>
          <div className="grid grid-cols-4 py-1">
            {MOVING_SCENES.map(({ id, label }) => (
              <SceneItem key={id} scene={id} label={label} />
            ))}
          </div>
          <DropdownMenuRadioItem value="off">Off</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
