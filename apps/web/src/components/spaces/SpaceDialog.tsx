import type { RepoInfo, Space } from "@nok/contracts";
import { Plus, X } from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Notice } from "@/components/thread/Notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RepoLine } from "./RepoLine";

export interface SpaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Set to edit an existing space; unset creates one. */
  space?: Space;
  inspectRepo: (path: string) => Promise<RepoInfo>;
  suggestRepos: () => Promise<RepoInfo[]>;
  onSave: (name: string, repoPaths: string[]) => Promise<unknown>;
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Name a space and pick its repos: from recent Claude Code sessions, or by pasting a path the
 * daemon checks. The first repo is where the agent works.
 */
export function SpaceDialog({
  open,
  onOpenChange,
  space,
  inspectRepo,
  suggestRepos,
  onSave,
}: SpaceDialogProps) {
  const nameId = useId();
  const pathId = useId();
  const [name, setName] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [repos, setRepos] = useState<RepoInfo[]>([]);
  const [path, setPath] = useState("");
  const [pathError, setPathError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [suggestions, setSuggestions] = useState<RepoInfo[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // The callback changes identity on every daemon update; only opening should reset the form.
  const suggest = useRef(suggestRepos);
  suggest.current = suggestRepos;

  // Fresh state each time it opens.
  useEffect(() => {
    if (!open) return;
    setName(space?.name ?? "");
    setNameEdited(Boolean(space));
    setRepos(space?.repos ?? []);
    setPath("");
    setPathError(null);
    setSaveError(null);
    setSuggestions(null);
    suggest.current().then(setSuggestions, () => setSuggestions([]));
  }, [open, space]);

  const add = (repo: RepoInfo) => {
    if (repos.some((r) => r.path === repo.path)) return;
    const next = [...repos, repo];
    setRepos(next);
    if (!nameEdited) setName(next[0]?.name ?? "");
  };
  const remove = (repoPath: string) => {
    const next = repos.filter((r) => r.path !== repoPath);
    setRepos(next);
    if (!nameEdited) setName(next[0]?.name ?? "");
  };

  const addPath = () => {
    if (!path.trim() || checking) return;
    setChecking(true);
    setPathError(null);
    inspectRepo(path.trim())
      .then(
        (repo) => {
          add(repo);
          setPath("");
        },
        (err) => setPathError(message(err)),
      )
      .finally(() => setChecking(false));
  };

  const canSave = name.trim().length > 0 && repos.length > 0 && !saving;
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setSaveError(null);
    onSave(
      name.trim(),
      repos.map((r) => r.path),
    )
      .then(
        () => onOpenChange(false),
        (err) => setSaveError(message(err)),
      )
      .finally(() => setSaving(false));
  };

  const unused = suggestions?.filter((s) => !repos.some((r) => r.path === s.path)) ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false}>
        <form onSubmit={save} className="flex flex-col gap-5">
          <DialogTitle>{space ? "Edit space" : "New space"}</DialogTitle>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={nameId} className="text-xs font-medium text-fg-2">
              Name
            </label>
            <Input
              id={nameId}
              value={name}
              placeholder="e.g. Storefront"
              maxLength={80}
              onChange={(e) => {
                setName(e.target.value);
                setNameEdited(true);
              }}
            />
          </div>

          <section aria-label="Repos in this space" className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-fg-2">Repos</span>
            {repos.length === 0 ? (
              <p className="text-note text-fg-muted">
                Add at least one. The first is where the agent works; the others it can read and
                edit too.
              </p>
            ) : (
              <div className="-mx-2 flex flex-col">
                {repos.map((repo) => (
                  <RepoLine
                    key={repo.path}
                    repo={repo}
                    action={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${repo.name}`}
                        onClick={() => remove(repo.path)}
                      >
                        <X className="size-3.5" strokeWidth={1.75} />
                      </Button>
                    }
                  />
                ))}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <label htmlFor={pathId} className="sr-only">
                Repo path
              </label>
              <Input
                id={pathId}
                value={path}
                placeholder="Paste a repo path, e.g. ~/dev/api"
                aria-invalid={pathError ? true : undefined}
                className="font-mono text-xs"
                onChange={(e) => {
                  setPath(e.target.value);
                  setPathError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addPath();
                  }
                }}
              />
              <Button
                type="button"
                variant="ghost"
                className="h-8"
                disabled={!path.trim() || checking}
                onClick={addPath}
              >
                {checking ? "Checking…" : "Add"}
              </Button>
            </div>
            {pathError && <p className="text-note text-danger">{pathError}</p>}
          </section>

          {(suggestions === null || unused.length > 0) && (
            <section aria-label="Suggested repos" className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-fg-2">Recent in Claude Code</span>
              {suggestions === null ? (
                <p className="text-note text-fg-subtle">Looking for repos…</p>
              ) : (
                <div className="-mx-2 flex max-h-48 flex-col overflow-y-auto">
                  {unused.map((repo) => (
                    <button
                      key={repo.path}
                      type="button"
                      onClick={() => add(repo)}
                      aria-label={`Add ${repo.name}`}
                      className="rounded-row text-left hover:bg-hover"
                    >
                      <RepoLine
                        repo={repo}
                        action={<Plus aria-hidden="true" className="size-3.5 text-fg-muted" />}
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {saveError && <Notice tone="danger">{saveError}</Notice>}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" disabled={!canSave}>
              {space ? "Save" : "Create space"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
