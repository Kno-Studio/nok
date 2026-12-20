import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@nok/ui/components/command";
import {
  FileSearch,
  Folder,
  Keyboard,
  MessageSquare,
  PanelLeft,
  PanelRight,
  Settings,
  SquarePen,
  SquareTerminal,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { keyLabels, type ShortcutId, shortcut } from "@/shortcuts/registry";
import { getSession, useNok } from "@/state/session";
import { findFile, openSettings, showWorkbench, ui, useUi } from "@/state/ui";

function Item({
  icon,
  label,
  keys,
  value,
  onSelect,
}: {
  icon: ReactNode;
  label: string;
  keys?: ShortcutId;
  value?: string;
  onSelect: () => void;
}) {
  return (
    <CommandItem
      value={value ?? label}
      onSelect={() => {
        ui.set({ paletteOpen: false });
        onSelect();
      }}
    >
      {icon}
      <span className="truncate">{label}</span>
      {keys && <CommandShortcut>{keyLabels(shortcut(keys).keys).join(" ")}</CommandShortcut>}
    </CommandItem>
  );
}

/** ⌘K: every command and every thread and space, one list. */
export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const spaces = useNok((s) => s.spaces);
  const threads = useNok((s) => s.threads);
  const profiles = useNok((s) => s.profiles);
  const session = getSession();
  const spaceName = (id: string | null) => spaces?.find((s) => s.id === id)?.name ?? "";

  return (
    <CommandDialog
      open={open}
      onOpenChange={(paletteOpen) => ui.set({ paletteOpen })}
      title="Command palette"
      description="Search threads, spaces and commands"
    >
      <Command loop>
        <CommandInput placeholder="Search threads, spaces and commands" />
        <CommandList>
          <CommandEmpty>Nothing matches.</CommandEmpty>
          <CommandGroup heading="Commands">
            <Item
              icon={<SquarePen />}
              label="New thread"
              keys="new-thread"
              onSelect={() => {
                session.openThread(null);
                ui.set({ view: "thread" });
              }}
            />
            <Item
              icon={<Folder />}
              label="New space"
              onSelect={() => ui.set({ spaceDialog: { open: true } })}
            />
            <Item
              icon={<PanelLeft />}
              label="Toggle sidebar"
              keys="sidebar"
              onSelect={() => ui.set({ sidebarOpen: !ui.get().sidebarOpen })}
            />
            <Item
              icon={<PanelRight />}
              label="Toggle workbench"
              keys="workbench"
              onSelect={() => ui.set({ workbenchOpen: !ui.get().workbenchOpen })}
            />
            <Item
              icon={<SquareTerminal />}
              label="Terminal"
              keys="terminal"
              onSelect={() => showWorkbench("terminal")}
            />
            <Item icon={<FileSearch />} label="Go to file" keys="find-file" onSelect={findFile} />
            <Item
              icon={<Settings />}
              label="Settings"
              keys="settings"
              onSelect={() => openSettings()}
            />
            <Item
              icon={<Keyboard />}
              label="Keyboard shortcuts"
              keys="shortcuts"
              onSelect={() => ui.set({ shortcutsOpen: true })}
            />
          </CommandGroup>
          {profiles && profiles.length > 1 && (
            <CommandGroup heading="Profiles">
              {profiles.map((profile) => (
                <Item
                  key={profile.id}
                  value={`profile ${profile.id} ${profile.name}`}
                  icon={<UserRound />}
                  label={`Switch to ${profile.name}`}
                  onSelect={() => {
                    session.selectProfile(profile.id);
                    ui.set({ view: "thread", paletteOpen: false });
                  }}
                />
              ))}
            </CommandGroup>
          )}
          {threads.order.length > 0 && (
            <CommandGroup heading="Threads">
              {threads.order.map((id) => {
                const thread = threads.byId[id];
                if (!thread) return null;
                return (
                  <Item
                    key={id}
                    value={`thread ${id} ${thread.title} ${spaceName(thread.spaceId)}`}
                    icon={<MessageSquare />}
                    label={thread.title}
                    onSelect={() => {
                      ui.set({ view: "thread" });
                      session.openThread(id);
                    }}
                  />
                );
              })}
            </CommandGroup>
          )}
          {spaces && spaces.length > 0 && (
            <CommandGroup heading="Spaces">
              {spaces.map((space) => (
                <Item
                  key={space.id}
                  value={`space ${space.id} ${space.name}`}
                  icon={<Folder />}
                  label={`New thread in ${space.name}`}
                  onSelect={() => {
                    session.selectSpace(space.id);
                    ui.set({ view: "thread" });
                  }}
                />
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
