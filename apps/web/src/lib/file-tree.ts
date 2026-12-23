import type { RepoFile } from "@nok/contracts";

export interface TreeNode {
  name: string;
  /** Path inside the repo; "" for a repo root. */
  path: string;
  repo: string;
  children: TreeNode[] | null;
}

/** Folders first, then files, each alphabetical; one root per repo. */
export function buildTree(files: RepoFile[]): TreeNode[] {
  const roots = new Map<string, TreeNode>();
  for (const file of files) {
    let root = roots.get(file.repo);
    if (!root) {
      root = { name: file.repo, path: "", repo: file.repo, children: [] };
      roots.set(file.repo, root);
    }
    const parts = file.path.split("/");
    let node = root;
    parts.forEach((name, i) => {
      const leaf = i === parts.length - 1;
      const path = parts.slice(0, i + 1).join("/");
      let next = node.children?.find((c) => c.name === name && (c.children === null) === leaf);
      if (!next) {
        next = { name, path, repo: file.repo, children: leaf ? null : [] };
        node.children?.push(next);
      }
      node = next;
    });
  }
  const sort = (nodes: TreeNode[]) => {
    nodes.sort(
      (a, b) =>
        Number(a.children === null) - Number(b.children === null) || a.name.localeCompare(b.name),
    );
    for (const n of nodes) if (n.children) sort(n.children);
    return nodes;
  };
  return sort([...roots.values()]);
}

/** Every folder that leads to `path`, as "repo:folder" keys, so it can be revealed. */
export function ancestors(repo: string, path: string): string[] {
  const parts = path.split("/").slice(0, -1);
  return [`${repo}:`, ...parts.map((_, i) => `${repo}:${parts.slice(0, i + 1).join("/")}`)];
}
