import { IconAction } from "@nok/ui/components/icon-action";
import { Copy, Play } from "lucide-react";
import { createContext, type ReactNode, use } from "react";
import { copyText } from "@/lib/copy";
import { commandIn, inlineCommand } from "@/lib/shell-command";

/** Runs a command in the thread's terminal. Null where the user can't write to the agent. */
export const RunContext = createContext<((command: string) => void) | null>(null);
const InTable = createContext(false);

export const TableCell = ({ children }: { children: ReactNode }) => (
  <InTable value={true}>
    <td className="border-b border-line px-2 py-1 align-top">{children}</td>
  </InTable>
);

function RunAction({ command }: { command: string }) {
  const run = use(RunContext);
  return (
    run && <IconAction icon={Play} label="Run and tell the agent" onClick={() => run(command)} />
  );
}

export function CodeActions({ code, language }: { code: string; language: string | null }) {
  const command = commandIn(code, language);
  return (
    <>
      {command && <RunAction command={command} />}
      <IconAction
        icon={Copy}
        label="Copy"
        onClick={() => void copyText(code, command ? "Command" : "Code")}
      />
    </>
  );
}

/** Agents list commands in tables. Anywhere else, buttons in the text would be in the way. */
export function InlineCode({ children }: { children: ReactNode }) {
  const inTable = use(InTable);
  const text = typeof children === "string" ? children : "";
  const command = inTable ? inlineCommand(text) : null;
  const code = (
    <code className="rounded-control bg-inset px-1 font-mono text-sm [pre_&]:bg-transparent [pre_&]:p-0 [pre_&]:text-xs">
      {children}
    </code>
  );
  if (!command) return code;
  return (
    <span className="inline-flex max-w-full items-center gap-1">
      {code}
      <span className="flex shrink-0">
        <RunAction command={command} />
        <IconAction icon={Copy} label="Copy" onClick={() => void copyText(text, "Command")} />
      </span>
    </span>
  );
}
