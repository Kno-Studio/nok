import { Button } from "@nok/ui/components/button";
import { LineCounts } from "@nok/ui/components/line-counts";
import { FileDiff } from "lucide-react";
import { useState } from "react";
import { type EditedFile, type RepoScope, relativePath, repoOf } from "@/lib/tool-summary";
import { showFile, showTab } from "@/state/workbench";
import { PathName } from "./PathName";

const SHOWN = 5;

/** At the end of a turn: the files it changed, by how much, a click from each. */
export function EditedFiles({ files, repos }: { files: EditedFile[]; repos?: RepoScope }) {
  const [all, setAll] = useState(false);
  const shown = all ? files : files.slice(0, SHOWN);
  const sum = (side: "additions" | "deletions") =>
    files.reduce((n, f) => n + (f.counts?.[side] ?? 0), 0);
  const open = (path: string) => {
    const repo = repoOf(path, repos);
    if (repo) showFile({ repo: repo.name, path: path.slice(repo.path.length + 1) });
  };
  return (
    <section
      aria-label="Files changed"
      className="flex flex-col gap-1 rounded-panel bg-raised p-1 text-sm"
    >
      <div className="flex h-row items-center gap-2 pr-1 pl-2">
        <FileDiff aria-hidden="true" className="size-4 text-tint-edit" strokeWidth={1.75} />
        <span className="font-semibold text-fg">
          {files.length} {files.length === 1 ? "file" : "files"} changed
        </span>
        <LineCounts additions={sum("additions")} deletions={sum("deletions")} />
        <Button
          variant="quiet"
          size="xs"
          className="ml-auto"
          onClick={() => showTab({ kind: "changes" })}
        >
          View changes
        </Button>
      </div>
      <ul className="flex flex-col">
        {shown.map(({ path, counts }) => (
          <li key={path}>
            <button
              type="button"
              onClick={() => open(path)}
              className="flex h-row w-full items-center gap-2 rounded-row px-2 text-left hover:bg-hover"
            >
              <span className="min-w-0 flex-1 truncate">
                <PathName path={relativePath(path, repos)} />
              </span>
              {counts && <LineCounts {...counts} />}
            </button>
          </li>
        ))}
      </ul>
      {files.length > SHOWN && (
        <Button variant="quiet" size="xs" className="self-start" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show ${files.length - SHOWN} more`}
        </Button>
      )}
    </section>
  );
}
