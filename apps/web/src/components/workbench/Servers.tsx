import type { DevServer } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Radio } from "lucide-react";
import { useState } from "react";
import { useServers } from "@/hooks/useServers";
import type { Scope } from "@/state/workbench";

const about = ({ repo, elsewhere }: DevServer) => (elsewhere ? `${repo}, your copy` : repo);

/** An empty Browser tab offers what already runs. */
export function ServerList({ scope, onOpen }: { scope: Scope; onOpen: (url: string) => void }) {
  const servers = useServers(scope, true);
  if (!servers?.length) {
    return (
      <EmptyState title="Nothing open">
        Type an address, or ask the agent to run and check your app.
      </EmptyState>
    );
  }
  return (
    <div className="flex h-full flex-col items-center justify-center px-6">
      <section aria-label="Running servers" className="flex w-full max-w-sm flex-col gap-1">
        <h2 className="px-2 text-xs text-fg-3">Running now</h2>
        <ul className="flex flex-col">
          {servers.map((server) => (
            <li key={server.port}>
              <button
                type="button"
                onClick={() => onOpen(server.url)}
                className="flex h-row w-full items-center gap-2 rounded-row px-2 text-left text-sm transition-colors hover:bg-hover"
              >
                <Radio className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                <span className="flex-1 truncate text-fg-2">
                  {server.title ?? `localhost:${server.port}`}
                </span>
                <span className="max-w-40 shrink-0 truncate text-xs text-fg-3">
                  {about(server)}
                </span>
                <span className="shrink-0 font-mono text-xs text-fg-3">{server.port}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** What runs from these repos, to open in one click. */
export function ServerMenu({ scope, onOpen }: { scope: Scope; onOpen: (url: string) => void }) {
  const [open, setOpen] = useState(false);
  const servers = useServers(scope, open);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="quiet"
            size="icon-sm"
            aria-label="Running servers"
            title="Running servers"
          >
            <Radio className="size-4" strokeWidth={1.75} />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto max-w-96 min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Running servers</DropdownMenuLabel>
          {servers?.map((server) => (
            <DropdownMenuItem key={server.port} onClick={() => onOpen(server.url)}>
              <span className="font-mono">{server.port}</span>
              <span className="truncate">{server.title ?? about(server)}</span>
              {server.title && <DropdownMenuShortcut>{about(server)}</DropdownMenuShortcut>}
            </DropdownMenuItem>
          ))}
          {servers?.length === 0 && (
            <DropdownMenuItem disabled>None from these repos</DropdownMenuItem>
          )}
          {!servers && <DropdownMenuItem disabled>Looking…</DropdownMenuItem>}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
