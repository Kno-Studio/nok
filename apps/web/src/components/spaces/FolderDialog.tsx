import type { FolderList } from "@nok/contracts";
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
import { SidebarRow } from "@nok/ui/components/sidebar-row";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { CornerLeftUp, Folder } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { getSession } from "@/state/session";

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Picks a folder, for a browser, which has no picker that gives a path. */
export function FolderDialog({
  open,
  onOpenChange,
  title,
  action,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  action: string;
  /** Closes the dialog once it settles; a failure stays on screen. */
  onPick: (path: string) => Promise<unknown>;
}) {
  const [list, setList] = useState<FolderList | null>(null);
  const [path, setPath] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  const fail = (err: unknown) => setError(message(err));
  const show = (next: FolderList) => {
    setList(next);
    setPath(next.path);
    setError(null);
  };
  const go = (to?: string) => {
    getSession().request("folder.list", { path: to }).then(show, fail);
  };
  const close = () => onOpenChange(false);

  // Starts where it was left, so opening a second project beside the first is quick.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only opening should load the list.
  useEffect(() => {
    if (open) go(list?.path);
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    // It can sit inside another dialog's form, which React would submit too.
    e.stopPropagation();
    setOpening(true);
    onPick(path.trim())
      .then(close, fail)
      .finally(() => setOpening(false));
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent showCloseButton={false}>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <DialogTitle>{title}</DialogTitle>
          <Input
            aria-label="Folder path"
            value={path}
            className="font-mono text-xs"
            onChange={(e) => setPath(e.target.value)}
            onKeyDown={(e) => {
              // Enter shows a path that was typed; a second Enter opens it.
              if (e.key !== "Enter" || path.trim() === list?.path) return;
              e.preventDefault();
              go(path.trim() || undefined);
            }}
          />
          <div className="-mx-2 flex h-60 flex-col overflow-y-auto">
            {!list && !error && (
              <Loading label="Loading folders">
                <SkeletonRows rows={8} icon />
              </Loading>
            )}
            {list?.parent && (
              <SidebarRow
                className="shrink-0"
                icon={<CornerLeftUp strokeWidth={1.75} />}
                label="Up one folder"
                onClick={() => go(list.parent ?? undefined)}
              />
            )}
            {list?.folders.map((f) => (
              <SidebarRow
                key={f.path}
                className="shrink-0"
                icon={<Folder strokeWidth={1.75} />}
                label={f.name}
                onClick={() => go(f.path)}
              />
            ))}
          </div>
          {error && <NoticeRow tone="danger">{error}</NoticeRow>}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" disabled={opening || !path.trim()}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
