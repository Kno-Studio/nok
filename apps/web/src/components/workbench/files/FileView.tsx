import type { FileContent } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { EmptyState } from "@nok/ui/components/empty-state";
import { Skeleton } from "@nok/ui/components/skeleton";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { getSession } from "@/state/session";
import type { FileTarget } from "@/state/ui";
import { ImageView } from "./ImageView";
import { OpenInEditor } from "./OpenInEditor";
import { TextView } from "./TextView";

interface FileViewProps {
  spaceId: string;
  threadId: string | null;
  file: FileTarget;
  showRepo: boolean;
  onBack: () => void;
}

const kb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function FileView({ spaceId, threadId, file, showRepo, onBack }: FileViewProps) {
  const [content, setContent] = useState<FileContent | { kind: "error"; message: string } | null>(
    null,
  );
  const { repo, path, line } = file;

  useEffect(() => {
    setContent(null);
    getSession()
      .request("repo.read", { spaceId, threadId, repo, path })
      .then(setContent, (e: Error) => setContent({ kind: "error", message: e.message }));
  }, [spaceId, threadId, repo, path]);

  const name = path.split("/").pop() ?? path;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-row shrink-0 items-center gap-1 pr-2 pl-1">
        <Button variant="ghost" size="icon-sm" aria-label="Back to files" onClick={onBack}>
          <ArrowLeft className="size-3.5" strokeWidth={1.75} />
        </Button>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg-2" title={path}>
          {showRepo && <span className="text-fg-3">{repo}/</span>}
          {path}
          {line && <span className="text-fg-3">:{line}</span>}
        </span>
        <OpenInEditor spaceId={spaceId} threadId={threadId} repo={repo} path={path} line={line} />
      </div>
      <div className="min-h-0 flex-1">
        {content === null ? (
          <div className="flex flex-col gap-2 px-4 pt-3">
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        ) : content.kind === "text" ? (
          <div className="flex h-full min-h-0 flex-col">
            {content.truncated && (
              <p className="px-4 py-1 text-xs text-fg-3">
                Showing the first 1 MB of {kb(content.size)}.
              </p>
            )}
            <TextView name={name} text={content.text} line={line} />
          </div>
        ) : content.kind === "image" ? (
          <ImageView name={name} src={`data:${content.mime};base64,${content.base64}`} />
        ) : content.kind === "binary" ? (
          <EmptyState title="Binary file">
            {kb(content.size)}. Open it in an editor to see it.
          </EmptyState>
        ) : content.kind === "too_large" ? (
          <EmptyState title="Too large to preview">{kb(content.size)}.</EmptyState>
        ) : (
          <EmptyState title="Couldn’t open this file">{content.message}</EmptyState>
        )}
      </div>
    </div>
  );
}
