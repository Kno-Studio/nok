import type { RepoChanges, ThreadMode } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { LineCounts } from "@nok/ui/components/line-counts";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { changeTotals } from "@/lib/change-totals";
import { ChangedFileSection } from "./ChangedFileSection";

/** Past this many files, diffs start closed so the list of files is what you see. */
const OPEN_UP_TO = 6;

interface ChangeListProps {
  repos: RepoChanges[];
  mode: ThreadMode;
}

export function ChangeList({ repos, mode }: ChangeListProps) {
  const totals = changeTotals(repos);
  const [openByDefault, setOpenByDefault] = useState(totals.files <= OPEN_UP_TO);
  // Files toggled away from the default.
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const files = repos.flatMap((repo) =>
    repo.files.map((file) => ({ repo: repo.name, file, key: `${repo.name}/${file.path}` })),
  );
  const isOpen = (key: string) => openByDefault !== toggled.has(key);
  const anyOpen = files.some((f) => isOpen(f.key));

  const toggle = (key: string) => {
    const next = new Set(toggled);
    if (!next.delete(key)) next.add(key);
    setToggled(next);
  };
  const toggleAll = () => {
    setOpenByDefault(!anyOpen);
    setToggled(new Set());
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-row shrink-0 items-center gap-2 pr-2.5 pl-4 text-xs text-fg-3">
        <span>
          {totals.files} {totals.files === 1 ? "file" : "files"}
        </span>
        <LineCounts additions={totals.additions} deletions={totals.deletions} />
        <Button
          variant="quiet"
          size="icon-sm"
          className="ml-auto"
          aria-label={anyOpen ? "Collapse all" : "Expand all"}
          title={anyOpen ? "Collapse all" : "Expand all"}
          onClick={toggleAll}
        >
          {anyOpen ? (
            <ChevronsDownUp className="size-3.5" strokeWidth={1.75} />
          ) : (
            <ChevronsUpDown className="size-3.5" strokeWidth={1.75} />
          )}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {files.map(({ repo, file, key }) => (
          <ChangedFileSection
            key={key}
            repo={repo}
            showRepo={repos.length > 1}
            file={file}
            yours={mode === "local" && !file.byThread}
            open={isOpen(key)}
            onToggle={() => toggle(key)}
          />
        ))}
      </div>
    </div>
  );
}
