/** +12 −4, leaving out a side with nothing in it. */
export function LineCounts({ additions, deletions }: { additions: number; deletions: number }) {
  return (
    <span className="flex shrink-0 gap-1.5 font-mono text-xs">
      {additions > 0 && <span className="text-add-fg">+{additions}</span>}
      {deletions > 0 && <span className="text-del-fg">−{deletions}</span>}
    </span>
  );
}
