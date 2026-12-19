import type { Space } from "@nok/contracts";
import { cn } from "cn";
import { Folder, FolderGit2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RowCount } from "./SidebarRow";

interface SpaceRowProps {
  space: Space;
  active: boolean;
  onSelect: () => void;
  onRename: (name: string) => void;
  onEditRepos: () => void;
  onRemove: () => void;
}

/** A space in the sidebar. Its ⋯ menu shows on hover or focus: Rename, Edit repos, Remove. */
export function SpaceRow({
  space,
  active,
  onSelect,
  onRename,
  onEditRepos,
  onRemove,
}: SpaceRowProps) {
  const [renaming, setRenaming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Renaming must not have the closing menu pull focus back to its trigger, so it waits for
  // the menu to finish closing and tells it not to return focus.
  const renameNext = useRef(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!renaming) return;
    // After the closing menu has settled focus, take it.
    const id = setTimeout(() => {
      field.current?.focus();
      field.current?.select();
    }, 0);
    return () => clearTimeout(id);
  }, [renaming]);

  if (renaming) {
    const finish = (value: string) => {
      setRenaming(false);
      const name = value.trim();
      if (name && name !== space.name) onRename(name);
    };
    return (
      <div className="flex min-h-8 items-center gap-2.5 rounded-row bg-hover px-2.5 py-1">
        <Folder aria-hidden="true" className="size-3.5 text-fg-muted" />
        <input
          ref={field}
          aria-label="Space name"
          defaultValue={space.name}
          maxLength={80}
          onBlur={(e) => finish(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") finish(e.currentTarget.value);
            if (e.key === "Escape") setRenaming(false);
          }}
          className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-ink outline-none"
        />
      </div>
    );
  }

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex min-h-8 w-full items-center gap-2.5 rounded-row px-2.5 py-1.5 text-left text-sm font-medium text-fg-strong transition-colors duration-150 ease-out hover:bg-hover",
          active && "bg-hover font-semibold text-ink",
        )}
      >
        <Folder aria-hidden="true" className="size-3.5 text-fg-muted" />
        <span className="flex-1 truncate">{space.name}</span>
        <span
          className={cn(
            "pr-0.5 group-focus-within:invisible group-hover:invisible",
            menuOpen && "invisible",
          )}
        >
          <RowCount value={space.repos.length} />
        </span>
      </button>
      <DropdownMenu
        open={menuOpen}
        onOpenChange={setMenuOpen}
        onOpenChangeComplete={(open) => {
          if (!open && renameNext.current) {
            renameNext.current = false;
            setRenaming(true);
          }
        }}
      >
        <DropdownMenuTrigger
          aria-label={`${space.name} options`}
          className={cn(
            "absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded-control text-fg-muted opacity-0 transition-opacity hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover:opacity-100",
            menuOpen && "bg-hover opacity-100",
          )}
        >
          <MoreHorizontal className="size-3.5" strokeWidth={1.75} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" finalFocus={() => !renameNext.current}>
          <DropdownMenuItem
            onClick={() => {
              renameNext.current = true;
            }}
          >
            <Pencil /> Rename
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onEditRepos}>
            <FolderGit2 /> Edit repos
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onRemove}>
            <Trash2 /> Remove
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
