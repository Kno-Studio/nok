import type { RepoFile, Space } from "@nok/contracts";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Input } from "@nok/ui/components/input";
import { Skeleton } from "@nok/ui/components/skeleton";
import { FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { matchFiles } from "@/lib/file-match";
import { ancestors } from "@/lib/file-tree";
import { getSession, useNok } from "@/state/session";
import { showFile, ui, useUi } from "@/state/ui";
import { FileTree } from "./FileTree";
import { FileView } from "./FileView";

interface FilesPaneProps {
  space: Space;
  threadId: string | null;
  /** Bumps when the thread's files change, so new files appear. */
  version: number;
}

export function FilesPane({ space, threadId, version }: FilesPaneProps) {
  const connected = useNok((s) => s.status === "connected");
  const openFile = useUi((s) => s.openFile);
  const findFile = useUi((s) => s.findFile);
  const [files, setFiles] = useState<RepoFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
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

  // One repo opens at its root; with several, each root is a row to expand.
  useEffect(() => {
    if (space.repos.length === 1) setExpanded(new Set([`${space.repos[0]?.name}:`]));
  }, [space.repos]);

  // Reveal the open file in the tree when coming back to it.
  useEffect(() => {
    if (!openFile) return;
    setExpanded((s) => new Set([...s, ...ancestors(openFile.repo, openFile.path)]));
  }, [openFile]);

  useEffect(() => {
    if (findFile > 0 && !openFile) filter.current?.focus();
  }, [findFile, openFile]);

  if (openFile) {
    return (
      <FileView
        spaceId={space.id}
        threadId={threadId}
        file={openFile}
        showRepo={multiRepo}
        onBack={() => ui.set({ openFile: null })}
      />
    );
  }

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
          <div className="flex flex-col gap-2 px-2 pt-1">
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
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
        ) : (
          <FileTree
            files={files}
            open={expanded}
            onToggle={(key) =>
              setExpanded((s) => {
                const next = new Set(s);
                if (!next.delete(key)) next.add(key);
                return next;
              })
            }
            onPick={(f) => showFile(f)}
          />
        )}
      </div>
    </div>
  );
}
