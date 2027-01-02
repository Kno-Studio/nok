import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { ChevronDown } from "lucide-react";
import type { ReactElement } from "react";
import {
  MOVING_SCENES,
  type StartScene,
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
  const scenes: { id: StartScene; label: string }[] = [
    { id: "theme", label: `Match the theme (${themed})` },
    ...MOVING_SCENES,
    { id: "off", label: "Off" },
  ];
  const pick = (next: StartScene) => {
    ui.set({ knocked: false });
    setAppearance({ scene: next });
  };
  const now = scene === "theme" ? themed : scenes.find(({ id }) => id === scene)?.label;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} aria-label={`Animation: ${now}`}>
        {scene === "off" ? "Animation off" : now}
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-48">
        <DropdownMenuRadioGroup value={scene} onValueChange={pick}>
          {scenes.map(({ id, label }) => (
            <DropdownMenuRadioItem key={id} value={id}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
