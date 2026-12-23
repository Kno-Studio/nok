import type { RepoFile } from "@nok/contracts";
import { Reveal } from "@nok/ui/components/reveal";
import { cn } from "cn";
import { ChevronRight, FileText, Folder } from "lucide-react";
import { useMemo } from "react";
import { buildTree, type TreeNode } from "@/lib/file-tree";

interface FileTreeProps {
  files: RepoFile[];
  open: Set<string>;
  onToggle: (key: string) => void;
  onPick: (file: RepoFile) => void;
  selected?: { repo: string; path: string } | null;
}

const keyOf = (n: TreeNode) => `${n.repo}:${n.path}`;

function Rows({ nodes, depth, ...props }: FileTreeProps & { nodes: TreeNode[]; depth: number }) {
  return nodes.map((node) => {
    const folder = node.children !== null;
    const key = keyOf(node);
    const expanded = props.open.has(key);
    const isSelected = props.selected?.repo === node.repo && props.selected.path === node.path;
    return (
      <li key={key}>
        <button
          type="button"
          aria-expanded={folder ? expanded : undefined}
          aria-current={isSelected ? "true" : undefined}
          onClick={() =>
            folder ? props.onToggle(key) : props.onPick({ repo: node.repo, path: node.path })
          }
          style={{ paddingLeft: `calc(var(--spacing) * ${2 + depth * 4})` }}
          className={cn(
            "flex h-6 w-full items-center gap-1 rounded-control pr-2 text-left text-sm",
            isSelected ? "bg-selected text-fg" : "text-fg-2 hover:bg-hover hover:text-fg",
            depth === 0 && "font-semibold text-fg",
          )}
        >
          {folder ? (
            <ChevronRight
              className={cn(
                "size-3 shrink-0 text-fg-4 transition-transform",
                expanded && "rotate-90",
              )}
              strokeWidth={2}
            />
          ) : (
            <span className="w-3 shrink-0" />
          )}
          {depth > 0 &&
            (folder ? (
              <Folder className="size-3.5 shrink-0 text-fg-3" strokeWidth={1.75} />
            ) : (
              <FileText className="size-3.5 shrink-0 text-fg-3" strokeWidth={1.75} />
            ))}
          <span className="truncate">{node.name}</span>
        </button>
        {node.children && (
          <Reveal open={expanded}>
            <ul>
              <Rows {...props} nodes={node.children} depth={depth + 1} />
            </ul>
          </Reveal>
        )}
      </li>
    );
  });
}

export function FileTree(props: FileTreeProps) {
  const tree = useMemo(() => buildTree(props.files), [props.files]);
  return (
    <ul aria-label="Files" className="flex flex-col">
      <Rows {...props} nodes={tree} depth={0} />
    </ul>
  );
}
