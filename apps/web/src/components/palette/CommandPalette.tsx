import type { ThreadState } from "@nok/client-runtime";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandMeta,
} from "@nok/ui/components/command";
import { Kbd } from "@nok/ui/components/kbd";
import { StatusMark } from "@nok/ui/components/status-mark";
import { MessageSquare, UserRound } from "lucide-react";
import { type ReactNode, useState } from "react";
import { paletteScore } from "@/lib/palette-match";
import { markFor } from "@/lib/thread-mark";
import { age } from "@/lib/time";
import { Keys } from "@/shortcuts/Keys";
import { getSession, useNok } from "@/state/session";
import { showThread, ui, useUi } from "@/state/ui";
import { usePaletteCommands } from "./commands";

/** Shown before you type; searching looks through all of them. */
const RECENT = 5;

function Item({
  id,
  icon,
  label,
  keywords = "",
  meta,
  onSelect,
}: {
  id: string;
  icon: ReactNode;
  label: string;
  keywords?: string;
  meta?: ReactNode;
  onSelect: () => void;
}) {
  return (
    <CommandItem
      value={id}
      keywords={[label, keywords]}
      onSelect={() => {
        ui.set({ paletteOpen: false });
        onSelect();
      }}
    >
      {icon}
      <span className="truncate">{label}</span>
      {meta && <CommandMeta>{meta}</CommandMeta>}
    </CommandItem>
  );
}

function ThreadItem({ thread, space }: { thread: ThreadState; space: string }) {
  const mark = markFor(thread);
  return (
    <Item
      id={`thread-${thread.id}`}
      icon={mark ? <StatusMark kind={mark} /> : <MessageSquare strokeWidth={1.75} />}
      label={thread.title}
      keywords={space}
      meta={
        <>
          <span className="max-w-40 truncate">{space}</span>
          <span className="w-8 text-right font-mono">
            {thread.statusAt ? age(thread.statusAt) : ""}
          </span>
        </>
      }
      onSelect={() => {
        showThread();
        getSession().openThread(thread.id);
      }}
    />
  );
}

/** ⌘K: recent threads, every command, and a search through both. */
export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  return (
    <CommandDialog
      open={open}
      onOpenChange={(paletteOpen) => ui.set({ paletteOpen })}
      title="Command palette"
      description="Search threads, spaces and commands"
    >
      <Palette />
    </CommandDialog>
  );
}

function Palette() {
  const [search, setSearch] = useState("");
  const spaces = useNok((s) => s.spaces);
  const threads = useNok((s) => s.threads);
  const profiles = useNok((s) => s.profiles);
  const commands = usePaletteCommands();
  const session = getSession();

  const recent = threads.order
    .flatMap((id) => threads.byId[id] ?? [])
    .sort((a, b) => (b.statusAt ?? 0) - (a.statusAt ?? 0));
  const shown = search ? recent : recent.filter((t) => !t.parent).slice(0, RECENT);

  return (
    <Command loop filter={(_, query, keywords) => paletteScore(keywords?.join(" ") ?? "", query)}>
      <CommandInput
        placeholder="Search threads and commands"
        value={search}
        onValueChange={setSearch}
      />
      <CommandList>
        <CommandEmpty>Nothing matches “{search}”.</CommandEmpty>
        {shown.length > 0 && (
          <CommandGroup heading={search ? "Threads" : "Recent threads"}>
            {shown.map((thread) => (
              <ThreadItem
                key={thread.id}
                thread={thread}
                space={spaces?.find((s) => s.id === thread.spaceId)?.name ?? ""}
              />
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading="Commands">
          {commands.map(({ id, icon: Icon, label, keywords, keys, run }) => (
            <Item
              key={id}
              id={id}
              icon={<Icon strokeWidth={1.75} />}
              label={label}
              keywords={keywords}
              meta={keys && <Keys id={keys} />}
              onSelect={run}
            />
          ))}
        </CommandGroup>
        {profiles && profiles.length > 1 && (
          <CommandGroup heading="Profiles">
            {profiles.map((profile) => (
              <Item
                key={profile.id}
                id={`profile-${profile.id}`}
                icon={<UserRound strokeWidth={1.75} />}
                label={`Switch to ${profile.name}`}
                keywords="profile"
                onSelect={() => {
                  session.selectProfile(profile.id);
                  showThread();
                }}
              />
            ))}
          </CommandGroup>
        )}
      </CommandList>
      <CommandFooter>
        <span>
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> Move
        </span>
        <span>
          <Kbd>↵</Kbd> Open
        </span>
        <span className="ml-auto">
          <Kbd>Esc</Kbd> Close
        </span>
      </CommandFooter>
    </Command>
  );
}
