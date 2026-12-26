import type { RepoFile, Space } from "@nok/contracts";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Input } from "@nok/ui/components/input";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { FileText } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { matchFiles } from "@/lib/file-match";
import { getSession, useNok } from "@/state/session";
import { useUi } from "@/state/ui";
import { setFolders, showFile, useFolders } from "@/state/workbench";
import { FileTree } from "./FileTree";

interface FilesPaneProps {
  space: Space;
  threadId: string | null;
  /** Bumps when the thread's files change, so new files appear. */
  version: number;
}

export function FilesPane({ space, threadId, version }: FilesPaneProps) {
  const connected = useNok((s) => s.status === "connected");
  const findFile = useUi((s) => s.findFile);
  const [files, setFiles] = useState<RepoFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // One repo opens at its root; with several, each root is a row to expand.
  const saved = useFolders(space.id);
  const expanded = useMemo(
    () => new Set(saved ?? (space.repos.length === 1 ? [`${space.repos[0]?.name}:`] : [])),
    [saved, space.repos],
  );
  const filter = useRef<HTMLInputElement>(null);
  const multiRepo = space.repos.length > 1;

  useEffect(() => {
    if (!connected) return;
    void version;
    getSession()
      .request("repo.files", { spaceId: space.id, threadId })
      .then(
        (r) => {
          setFiles(r.files);
          setError(null);
        },
        (e: Error) => setError(e.message),
      );
  }, [connected, space.id, threadId, version]);

  useEffect(() => {
    if (findFile > 0) filter.current?.focus();
  }, [findFile]);

  const matches = query && files ? matchFiles(files, query, 200) : null;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-3 pt-2 pb-2">
        <Input
          ref={filter}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            const first = matches?.[0];
            if (e.key === "Enter" && first) showFile(first);
            if (e.key === "Escape") setQuery("");
          }}
          placeholder="Go to file"
          aria-label="Go to file"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {error ? (
          <EmptyState title="Couldn’t list files">{error}</EmptyState>
        ) : files === null ? (
          <Loading label="Loading files">
            <SkeletonRows rows={10} icon className="h-6" />
          </Loading>
        ) : matches ? (
          matches.length === 0 ? (
            <EmptyState title="No matching files" />
          ) : (
            <ul aria-label="Matching files" className="flex flex-col">
              {matches.map((f) => (
                <li key={`${f.repo}/${f.path}`}>
                  <button
                    type="button"
                    onClick={() => showFile(f)}
                    className="flex h-6 w-full items-center gap-2 rounded-control px-2 text-left text-sm text-fg-2 hover:bg-hover hover:text-fg"
                  >
                    <FileText className="size-3.5 shrink-0 text-fg-3" strokeWidth={1.75} />
                    <span className="truncate">{f.path}</span>
                    {multiRepo && (
                      <span className="ml-auto shrink-0 text-xs text-fg-3">{f.repo}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : files.length === 0 ? (
          <EmptyState title="No files">This folder is empty, or git ignores all of it.</EmptyState>
        ) : (
          <FileTree
            files={files}
            open={expanded}
            onToggle={(key) => {
              const next = new Set(expanded);
              if (!next.delete(key)) next.add(key);
              setFolders(space.id, [...next]);
            }}
            onPick={(f) => showFile(f)}
          />
        )}
      </div>
    </div>
  );
}
