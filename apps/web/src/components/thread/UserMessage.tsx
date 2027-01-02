import type { TranscriptItem } from "@nok/client-runtime";
import { readTerminalReport, splitElements, withElements } from "@nok/contracts";
import { IconAction } from "@nok/ui/components/icon-action";
import { cn } from "cn";
import { Copy, GitFork, Pencil, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useNow } from "@/hooks/useNow";
import { copyText } from "@/lib/copy";
import { fullTime, timeAgo } from "@/lib/time";
import { ElementChips } from "./ElementChips";
import { MessageEditor } from "./MessageEditor";
import { MessageImages } from "./MessageImages";
import { TerminalReportRow } from "./TerminalReportRow";

export type UserItem = Extract<TranscriptItem, { kind: "user" }>;

/** What can be done from one of the user's messages. */
export interface MessageActions {
  fork: (message: UserItem) => void;
  rewind: (message: UserItem) => void;
  /** Resolves false when the message couldn't be replaced. */
  edit: (message: UserItem, text: string) => Promise<boolean>;
  /** Runs a command in the terminal and tells the agent how it went. */
  run: (command: string) => void;
}

interface UserMessageProps {
  item: UserItem;
  /** Missing in a sub-thread, whose messages come from an agent. */
  actions?: MessageActions;
  running: boolean;
  latest: boolean;
}

/** One of the user's messages, with its time and actions underneath. */
export function UserMessage({ item, actions, running, latest }: UserMessageProps) {
  const now = useNow();
  const [editing, setEditing] = useState(false);
  const report = readTerminalReport(item.text);
  if (report) return <TerminalReportRow {...report} />;

  const { text, elements } = splitElements(item.text);
  if (editing && actions) {
    return (
      <div data-turn className="flex w-full flex-col items-end gap-2">
        <MessageImages ids={item.images} />
        <MessageEditor
          text={text}
          canBeEmpty={item.images.length > 0 && elements.length === 0}
          onCancel={() => setEditing(false)}
          onSave={(next) => actions.edit(item, withElements(next, elements))}
        />
      </div>
    );
  }

  return (
    <div data-turn className="group/message flex max-w-[85%] flex-col items-end gap-2 self-end">
      <MessageImages ids={item.images} />
      <ElementChips elements={elements} />
      {text && (
        <div className="rounded-row bg-block px-3 py-2 text-base whitespace-pre-wrap text-fg">
          {text}
        </div>
      )}
      <div
        className={cn(
          "-mt-1 -mb-3 flex h-control items-center transition-opacity focus-within:opacity-100 group-hover/message:opacity-100",
          !latest && "opacity-0",
        )}
      >
        {item.at !== null && (
          <time
            dateTime={new Date(item.at).toISOString()}
            title={fullTime(item.at)}
            // The minutes ticking by would be read out.
            aria-live="off"
            className="px-1 text-xs text-fg-3"
          >
            {timeAgo(item.at, now)}
          </time>
        )}
        {actions && (
          <>
            <IconAction icon={GitFork} label="Fork from here" onClick={() => actions.fork(item)} />
            <IconAction
              icon={RotateCcw}
              label="Rewind to here"
              disabled={running}
              onClick={() => actions.rewind(item)}
            />
            <IconAction
              icon={Pencil}
              label="Edit"
              disabled={running}
              onClick={() => setEditing(true)}
            />
          </>
        )}
        {text && <IconAction icon={Copy} label="Copy" onClick={() => void copyText(text)} />}
      </div>
    </div>
  );
}
