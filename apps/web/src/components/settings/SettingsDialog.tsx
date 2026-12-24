import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@nok/ui/components/dialog";
import { SidebarRow } from "@nok/ui/components/sidebar-row";
import {
  Bot,
  Gauge,
  Keyboard,
  LayoutPanelLeft,
  type LucideIcon,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import type { ComponentType } from "react";
import { CommandRunDialog } from "@/components/shell/CommandRunDialog";
import { type SettingsSection, ui, useUi } from "@/state/ui";
import { AgentsSettings } from "./AgentsSettings";
import { AppearanceSettings } from "./AppearanceSettings";
import { GeneralSettings } from "./GeneralSettings";
import { LayoutSettings } from "./LayoutSettings";
import { PermissionsSettings } from "./PermissionsSettings";
import { ProfilesSettings } from "./ProfilesSettings";
import { ShortcutsSettings } from "./ShortcutsSettings";
import { UsageSettings } from "./UsageSettings";

interface Section {
  label: string;
  hint: string;
  icon: LucideIcon;
  Content: ComponentType;
}

const SECTIONS: Record<SettingsSection, Section> = {
  general: {
    label: "General",
    hint: "Your editor, and when Nok gets your attention.",
    icon: SlidersHorizontal,
    Content: GeneralSettings,
  },
  appearance: {
    label: "Appearance",
    hint: "Colours, and how the sidebar looks.",
    icon: Palette,
    Content: AppearanceSettings,
  },
  layout: {
    label: "Layout",
    hint: "Where the chat, terminal, browser and files go. Drag tabs in the app to move them too.",
    icon: LayoutPanelLeft,
    Content: LayoutSettings,
  },
  profiles: {
    label: "Profiles",
    hint: "Each has its own spaces, memory and git identity. Swipe the sidebar to switch.",
    icon: UserRound,
    Content: ProfilesSettings,
  },
  permissions: {
    label: "Permissions",
    hint: "Folders you trust, and commands an agent may run without asking.",
    icon: ShieldCheck,
    Content: PermissionsSettings,
  },
  agents: {
    label: "Agents",
    hint: "The coding agents Nok works through.",
    icon: Bot,
    Content: AgentsSettings,
  },
  usage: {
    label: "Usage & details",
    hint: "What’s left of your plans, and where it went.",
    icon: Gauge,
    Content: UsageSettings,
  },
  shortcuts: {
    label: "Shortcuts",
    hint: "Press ⌘/ anywhere to see these.",
    icon: Keyboard,
    Content: ShortcutsSettings,
  },
};
const IDS = Object.keys(SECTIONS) as SettingsSection[];

/** Settings over whatever you were doing. Its size is fixed, so sections don't move it. */
export function SettingsDialog() {
  const open = useUi((s) => s.settingsOpen);
  const section = useUi((s) => s.settingsSection);
  const { label, hint, Content } = SECTIONS[section];
  return (
    <Dialog open={open} onOpenChange={(settingsOpen) => ui.set({ settingsOpen })}>
      <DialogContent className="h-[min(680px,calc(100vh-96px))] w-[min(920px,calc(100vw-48px))] flex-row gap-0 overflow-hidden p-0">
        <nav aria-label="Settings" className="flex w-52 shrink-0 flex-col gap-0.5 bg-canvas p-3">
          <span className="px-2 pt-1 pb-3 text-sm font-semibold text-fg">Settings</span>
          {IDS.map((id) => {
            const { icon: Icon, label } = SECTIONS[id];
            return (
              <SidebarRow
                key={id}
                icon={<Icon strokeWidth={1.75} />}
                label={label}
                active={id === section}
                onClick={() => ui.set({ settingsSection: id })}
              />
            );
          })}
        </nav>
        <div key={section} className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto p-6">
          <header className="flex flex-col gap-1 pr-8 pl-1">
            <DialogTitle className="text-lg">{label}</DialogTitle>
            <DialogDescription className="text-fg-3">{hint}</DialogDescription>
          </header>
          <Content />
        </div>
        <CommandRunDialog />
      </DialogContent>
    </Dialog>
  );
}
