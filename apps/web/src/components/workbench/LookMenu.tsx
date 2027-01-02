import { BROWSER_SCREENS, type BrowserLook } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { Laptop, type LucideIcon, MonitorSmartphone, Smartphone, Tablet } from "lucide-react";

const SIZES: { id: BrowserLook["size"]; label: string; icon: LucideIcon }[] = [
  { id: "fit", label: "Fit the pane", icon: MonitorSmartphone },
  { id: "phone", label: "Phone", icon: Smartphone },
  { id: "tablet", label: "Tablet", icon: Tablet },
  { id: "laptop", label: "Laptop", icon: Laptop },
];
const THEMES: { id: BrowserLook["theme"]; label: string }[] = [
  { id: "system", label: "Same as this computer" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

/** Picks the screen and the theme a page is tried with. */
export function LookMenu({
  look,
  disabled,
  onChange,
}: {
  look: BrowserLook;
  disabled: boolean;
  onChange: (look: BrowserLook) => void;
}) {
  const Icon = SIZES.find((s) => s.id === look.size)?.icon ?? MonitorSmartphone;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="quiet"
            size="icon-sm"
            aria-label="Screen and theme"
            title="Screen and theme"
            disabled={disabled}
          >
            <Icon className="size-4" strokeWidth={1.75} />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Screen</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={look.size}
            onValueChange={(size) => onChange({ ...look, size })}
          >
            {SIZES.map(({ id, label, icon: Each }) => (
              <DropdownMenuRadioItem key={id} value={id} closeOnClick>
                <Each strokeWidth={1.75} />
                {label}
                {id !== "fit" && (
                  <DropdownMenuShortcut>
                    {BROWSER_SCREENS[id].width} × {BROWSER_SCREENS[id].height}
                  </DropdownMenuShortcut>
                )}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={look.theme}
            onValueChange={(theme) => onChange({ ...look, theme })}
          >
            {THEMES.map(({ id, label }) => (
              <DropdownMenuRadioItem key={id} value={id} closeOnClick>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
