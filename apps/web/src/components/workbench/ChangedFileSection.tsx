import type { ChangedFile } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { LineCounts } from "@nok/ui/components/line-counts";
import { Reveal } from "@nok/ui/components/reveal";
import { cn } from "cn";
import { ChevronRight, FileSearch } from "lucide-react";
import { showFile } from "@/state/workbench";
import { FilePatch } from "./FilePatch";

const STATUS: Record<ChangedFile["status"], { letter: string; name: string }> = {
  added: { letter: "A", name: "Added" },
  modified: { letter: "M", name: "Modified" },
  deleted: { letter: "D", name: "Deleted" },
  renamed: { letter: "R", name: "Renamed" },
};

interface ChangedFileSectionProps {
  repo: string;
  showRepo: boolean;
  file: ChangedFile;
  /** Edited by you, not by the thread, in a checkout you share. */
  yours: boolean;
  open: boolean;
  onToggle: () => void;
}

/** One changed file: a row that stays in view while its diff scrolls under it. */
export function ChangedFileSection({
  repo,
  showRepo,
  file,
  yours,
  open,
  onToggle,
}: ChangedFileSectionProps) {
  const slash = file.path.lastIndexOf("/") + 1;
  const folder = `${showRepo ? `${repo}/` : ""}${file.path.slice(0, slash)}`;
  const status = STATUS[file.status];
  return (
    <section aria-label={file.path}>
      <div className="group sticky top-0 z-10 bg-raised px-2">
        <button
          type="button"
          aria-expanded={open}
          title={file.path}
          onClick={onToggle}
          className="flex h-row w-full items-center gap-2 rounded-row pr-8 pl-2 text-left text-sm outline-none hover:bg-hover focus-visible:bg-hover"
        >
          <ChevronRight
            aria-hidden="true"
            className={cn("size-3 shrink-0 text-fg-3 transition-transform", open && "rotate-90")}
            strokeWidth={2}
          />
          <abbr
            title={status.name}
            className="w-3 shrink-0 font-mono text-xs text-fg-3 no-underline"
          >
            {status.letter}
          </abbr>
          <span className="flex min-w-0 flex-1 gap-2">
            <span className={cn("max-w-full shrink-0 truncate", yours ? "text-fg-3" : "text-fg")}>
              {file.path.slice(slash)}
            </span>
            <span className="truncate text-fg-3">{folder.replace(/\/$/, "")}</span>
          </span>
          {yours && <span className="shrink-0 text-xs text-fg-3">yours</span>}
          {file.additions === null ? (
            <span className="shrink-0 text-xs text-fg-3">binary</span>
          ) : (
            <LineCounts additions={file.additions} deletions={file.deletions ?? 0} />
          )}
        </button>
        {file.status !== "deleted" && (
          <Button
            variant="quiet"
            size="icon-sm"
            aria-label={`Show ${file.path}`}
            title="Show file"
            className="absolute top-px right-2.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            onClick={() => showFile({ repo, path: file.path })}
          >
            <FileSearch className="size-3.5" strokeWidth={1.75} />
          </Button>
        )}
      </div>
      <Reveal open={open}>
        {file.patch ? (
          <div className="px-2 pt-1 pb-3">
            <div className="overflow-hidden rounded-row">
              <FilePatch patch={file.patch} />
            </div>
          </div>
        ) : (
          <p className="pt-1 pb-3 pl-9 text-sm text-fg-3">
            {file.additions === null ? "Binary file." : "Too large to show here."}
          </p>
        )}
      </Reveal>
    </section>
  );
}
