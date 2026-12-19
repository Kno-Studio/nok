import type { Space } from "@nok/contracts";
import { ChevronDown, Folder } from "lucide-react";
import { RepoLine } from "@/components/spaces/RepoLine";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";

/** "fae-crm-api +2" under the composer; opens the space's repos. */
export function RepoChip({ space, onEditRepos }: { space: Space; onEditRepos: () => void }) {
  const [first, ...rest] = space.repos;
  const label = first ? `${first.name}${rest.length ? ` +${rest.length}` : ""}` : "No repos";
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="quiet" size="chip" />}>
        <span className="flex [&_svg]:size-3.25">
          <Folder strokeWidth={1.75} />
        </span>
        {label}
        <ChevronDown aria-hidden="true" className="size-2.75 opacity-70" strokeWidth={2} />
      </PopoverTrigger>
      <PopoverContent className="w-96">
        <PopoverTitle className="px-2 pt-1 pb-0.5 text-meta text-fg-subtle">
          Repos in {space.name}
        </PopoverTitle>
        <div className="flex flex-col">
          {space.repos.map((repo, i) => (
            <RepoLine
              key={repo.path}
              repo={repo}
              action={i === 0 ? <span className="text-meta text-fg-subtle">works here</span> : null}
            />
          ))}
        </div>
        <Button variant="ghost" size="xs" className="mt-1 self-start" onClick={onEditRepos}>
          Edit repos
        </Button>
      </PopoverContent>
    </Popover>
  );
}
