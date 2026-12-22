import type { Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@nok/ui/components/popover";
import { ChevronDown, Folder } from "lucide-react";
import { RepoLine } from "@/components/spaces/RepoLine";
import { ui } from "@/state/ui";

export function RepoChip({ space }: { space: Space }) {
  const [first, ...rest] = space.repos;
  const label = first ? `${first.name}${rest.length ? ` +${rest.length}` : ""}` : "No folders";
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="quiet" size="chip" />}>
        <Folder className="size-3.5" strokeWidth={1.75} />
        {label}
        <ChevronDown aria-hidden="true" className="size-3 text-fg-4" strokeWidth={2} />
      </PopoverTrigger>
      <PopoverContent side="top" align="start" sideOffset={8} className="w-96">
        <PopoverTitle className="px-2 pt-1">Folders in {space.name}</PopoverTitle>
        <div className="flex flex-col">
          {space.repos.map((repo, i) => (
            <RepoLine
              key={repo.path}
              repo={repo}
              action={i === 0 ? <span className="text-xs text-fg-3">works here</span> : null}
            />
          ))}
        </div>
        <Button
          variant="ghost"
          size="xs"
          className="mt-1 self-start"
          onClick={() => ui.set({ spaceDialog: { open: true, space } })}
        >
          Edit folders
        </Button>
      </PopoverContent>
    </Popover>
  );
}
