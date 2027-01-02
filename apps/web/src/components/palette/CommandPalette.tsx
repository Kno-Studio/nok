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
import { MessageSquare } from "lucide-react";
import { type ReactNode, useState } from "react";
import { NokMark } from "@/components/NokMark";
import { paletteScore } from "@/lib/palette-match";
import { markFor } from "@/lib/thread-mark";
import { age } from "@/lib/time";
import { Keys } from "@/shortcuts/Keys";
import { byRecent, noteCommand, recentCommands } from "@/state/recent-commands";
import { getSession, useNok } from "@/state/session";
import { showThread, ui, useUi } from "@/state/ui";
import { type PaletteCommand, usePaletteCommands } from "./commands";

/** Shown before you type; searching looks through all of them. */
const RECENT = 5;
const KNOCK = /^\s*(k?noc?k)\s+(k?noc?k)\s*$/i;
const GROUPS = ["Commands", "Themes", "Profiles"] as const;

const matchedText = (label: string, keywords = "") => `${label} ${keywords}`;

function Item({
  id,
  icon,
  label,
  keywords,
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
      keywords={[matchedText(label, keywords)]}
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

function CommandRow({ command }: { command: PaletteCommand }) {
  const { id, icon: Icon, label, keywords, keys, current, run } = command;
  return (
    <Item
      id={id}
      icon={<Icon strokeWidth={1.75} />}
      label={label}
      keywords={keywords}
      meta={current ? "Current" : keys && <Keys id={keys} />}
      onSelect={() => {
        noteCommand(id);
        run();
      }}
    />
  );
}

/** ⌘K: recent threads, recent commands, every other command, and a search through both. */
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
  // Read once, so the list doesn't jump as the palette closes.
  const [used] = useState(recentCommands);
  const commands = byRecent(usePaletteCommands(), used);
  // A search ranks everything together, and equal matches stay in recent order.
  const recentlyUsed = search
    ? []
    : commands.filter(({ id }) => used.includes(id)).slice(0, RECENT);
  const groups = [
    { heading: "Recently used", items: recentlyUsed },
    ...GROUPS.map((group) => ({
      heading: group,
      items: commands.filter((c) => c.group === group && !recentlyUsed.includes(c)),
    })),
  ];

  const recent = threads.order
    .flatMap((id) => threads.byId[id] ?? [])
    .sort((a, b) => (b.statusAt ?? 0) - (a.statusAt ?? 0));
  const knock = KNOCK.test(search);
  const shown = knock ? [] : search ? recent : recent.filter((t) => !t.parent).slice(0, RECENT);

  // cmdk sorts items inside a group, but not the groups.
  if (search) {
    const best = ({ items }: (typeof groups)[number]) =>
      Math.max(0, ...items.map((c) => paletteScore(matchedText(c.label, c.keywords), search)));
    groups.sort((a, b) => best(b) - best(a));
  }

  return (
    <Command loop filter={(_, query, keywords) => paletteScore(keywords?.join(" ") ?? "", query)}>
      <CommandInput
        placeholder="Search threads and commands"
        value={search}
        onValueChange={setSearch}
      />
      {/* cmdk moves rows while it searches. A new list puts them back. */}
      <CommandList key={search ? "search" : "all"}>
        {knock && (
          <Item
            id="knock"
            icon={<NokMark size={14} />}
            label="Who’s there?"
            keywords={search}
            onSelect={() => {
              getSession().openThread(null);
              showThread();
              ui.set({ knocked: true });
            }}
          />
        )}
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
        {groups.map(
          ({ heading, items }) =>
            !knock &&
            items.length > 0 && (
              <CommandGroup key={heading} heading={heading}>
                {items.map((command) => (
                  <CommandRow key={command.id} command={command} />
                ))}
              </CommandGroup>
            ),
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
