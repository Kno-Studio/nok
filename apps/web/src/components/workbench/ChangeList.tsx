import type { ChangedFile, RepoChanges, ThreadMode } from "@nok/contracts";
import { cn } from "@/lib/utils";
import { FilePatch } from "./FilePatch";

const STATUS_LETTER: Record<ChangedFile["status"], string> = {
  added: "A",
  modified: "M",
  deleted: "D",
  renamed: "R",
};

const fileId = (repo: string, path: string) => `change-${repo}-${path}`.replace(/[^\w-]/g, "_");

function Counts({ file }: { file: ChangedFile }) {
  if (file.additions === null) return <span className="text-fg-subtle">binary</span>;
  return (
    <span className="font-mono">
      {file.additions > 0 && <span className="text-add-fg">+{file.additions}</span>}
      {file.additions > 0 && (file.deletions ?? 0) > 0 && " "}
      {(file.deletions ?? 0) > 0 && <span className="text-del-fg">−{file.deletions}</span>}
    </span>
  );
}

interface ChangeListProps {
  repos: RepoChanges[];
  mode: ThreadMode;
}

/** Changed files grouped by repo, then each file's diff. Clicking a file scrolls to it. */
export function ChangeList({ repos, mode }: ChangeListProps) {
  const withFiles = repos.filter((r) => r.files.length > 0);
  const label = (repo: string, path: string) => (repos.length > 1 ? `${repo}/${path}` : path);
  return (
    <div className="flex flex-col gap-4 pb-6">
      <div className="flex flex-col gap-3 px-3">
        {withFiles.map((repo) => (
          <div key={repo.name} className="flex flex-col gap-px">
            {repos.length > 1 && (
              <span className="px-2 pb-1 text-meta text-fg-subtle">{repo.name}</span>
            )}
            {repo.files.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() =>
                  document
                    .getElementById(fileId(repo.name, file.path))
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
                className={cn(
                  "flex min-h-7.5 items-center gap-2.5 rounded-row px-2 text-left text-note hover:bg-hover",
                  !file.byThread && "text-fg-muted",
                )}
              >
                <span className="w-3 font-mono text-kbd text-fg-subtle">
                  {STATUS_LETTER[file.status]}
                </span>
                <span className="min-w-0 flex-1 truncate">{file.path}</span>
                {mode === "local" && !file.byThread && (
                  <span className="text-meta text-fg-subtle">yours</span>
                )}
                <Counts file={file} />
              </button>
            ))}
          </div>
        ))}
      </div>
      {withFiles.flatMap((repo) =>
        repo.files.map((file) => (
          <section
            key={`${repo.name}/${file.path}`}
            id={fileId(repo.name, file.path)}
            className="scroll-mt-2"
          >
            <div className="sticky top-0 z-10 flex h-8 items-center gap-2 bg-background px-5 text-note">
              <span className="min-w-0 flex-1 truncate font-mono text-xs">
                {label(repo.name, file.path)}
              </span>
              <Counts file={file} />
            </div>
            {file.patch ? (
              <div className="px-3">
                <FilePatch patch={file.patch} />
              </div>
            ) : (
              <p className="px-5 text-note text-fg-muted">
                {file.additions === null ? "Binary file." : "Too large to show here."}
              </p>
            )}
          </section>
        )),
      )}
    </div>
  );
}
