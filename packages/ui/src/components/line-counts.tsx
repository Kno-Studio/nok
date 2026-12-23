/** +12 −4, leaving out a side with nothing in it. */
function LineCounts({ additions, deletions }: { additions: number; deletions: number }) {
  return (
    <span className="inline-flex shrink-0 gap-1.5 font-mono text-xs">
      {additions > 0 && <span className="text-add-fg">+{additions.toLocaleString()}</span>}
      {deletions > 0 && <span className="text-del-fg">−{deletions.toLocaleString()}</span>}
    </span>
  );
}

export { LineCounts };
