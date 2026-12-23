import { desktopBridge } from "@nok/client-runtime";
import type { Profile, RepoInfo, Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from "@nok/ui/components/dialog";
import { Input } from "@nok/ui/components/input";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { Toggle } from "@nok/ui/components/toggle";
import { FolderOpen, Plus, X } from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { FolderDialog } from "./FolderDialog";
import { RepoLine } from "./RepoLine";

export interface SpaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  space?: Space;
  inspectRepo: (path: string) => Promise<RepoInfo>;
  suggestRepos: () => Promise<RepoInfo[]>;
  /** Shown as a choice only when there's more than one. */
  profiles?: Profile[];
  /** Where a new space goes. */
  defaultProfileId?: string;
  onSave: (name: string, repoPaths: string[], profileId?: string) => Promise<unknown>;
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function SpaceDialog({
  open,
  onOpenChange,
  space,
  inspectRepo,
  suggestRepos,
  profiles = [],
  defaultProfileId,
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
  const [picking, setPicking] = useState(false);
  const [suggestions, setSuggestions] = useState<RepoInfo[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | undefined>(undefined);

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
    setPicking(false);
    setSaveError(null);
    setProfileId(space?.profileId ?? defaultProfileId);
    setSuggestions(null);
    suggest.current().then(setSuggestions, () => setSuggestions([]));
  }, [open, space, defaultProfileId]);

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

  const addPath = (from: string) => {
    if (!from.trim() || checking) return;
    setChecking(true);
    setPathError(null);
    inspectRepo(from.trim())
      .then(
        (repo) => {
          add(repo);
          setPath("");
        },
        (err) => setPathError(message(err)),
      )
      .finally(() => setChecking(false));
  };
  const openFolder = async () => {
    const bridge = desktopBridge();
    if (!bridge) return setPicking(true);
    const picked = await bridge.pickFolder();
    if (picked) addPath(picked);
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
      profileId,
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
      <DialogContent
        showCloseButton={false}
        className="transition-opacity data-nested-dialog-open:opacity-0"
      >
        <form onSubmit={save} className="flex flex-col gap-5">
          <DialogTitle>{space ? `Edit ${space.name}` : "New space"}</DialogTitle>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={nameId} className="text-xs font-semibold text-fg-2">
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

          {profiles.length > 1 && (
            <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
              <legend className="pb-1.5 text-xs font-semibold text-fg-2">Profile</legend>
              <div className="flex flex-wrap gap-1">
                {profiles.map((p) => (
                  <Toggle
                    key={p.id}
                    pressed={profileId === p.id}
                    onPressedChange={() => setProfileId(p.id)}
                  >
                    {p.name}
                  </Toggle>
                ))}
              </div>
            </fieldset>
          )}

          <section aria-label="Folders in this space" className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-fg-2">Folders</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={checking}
                onClick={() => void openFolder()}
              >
                <FolderOpen className="size-3.5" strokeWidth={1.75} />
                Open folder
              </Button>
            </div>
            {repos.length === 0 ? (
              <p className="text-sm text-fg-3">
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
                Folder path
              </label>
              <Input
                id={pathId}
                value={path}
                placeholder="Paste a path, e.g. ~/dev/api"
                aria-invalid={pathError ? true : undefined}
                className="font-mono text-xs"
                onChange={(e) => {
                  setPath(e.target.value);
                  setPathError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addPath(path);
                  }
                }}
              />
              <Button
                type="button"
                variant="ghost"
                className="h-8"
                disabled={!path.trim() || checking}
                onClick={() => addPath(path)}
              >
                {checking ? "Checking…" : "Add"}
              </Button>
            </div>
            {pathError && <p className="text-sm text-danger">{pathError}</p>}
          </section>

          {(suggestions === null || unused.length > 0) && (
            <section aria-label="Suggested repos" className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-fg-2">Recent with your agents</span>
              {suggestions === null ? (
                <Loading label="Looking for repos" className="-mx-2">
                  <SkeletonRows rows={3} />
                </Loading>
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
                        action={<Plus aria-hidden="true" className="size-3.5 text-fg-3" />}
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {saveError && <NoticeRow tone="danger">{saveError}</NoticeRow>}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" disabled={!canSave}>
              {space ? "Save" : "Create space"}
            </Button>
          </DialogFooter>
        </form>
        <FolderDialog
          open={picking}
          onOpenChange={setPicking}
          title="Add folder"
          action="Add"
          onPick={(picked) => inspectRepo(picked).then(add)}
        />
      </DialogContent>
    </Dialog>
  );
}
