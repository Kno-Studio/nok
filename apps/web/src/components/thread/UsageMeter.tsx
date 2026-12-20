export function UsageMeter({ plan, percentLeft }: { plan: string; percentLeft: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(percentLeft)));
  return (
    <span
      role="img"
      aria-label={`${plan} usage: ${pct} percent left in this window`}
      className="flex shrink-0 items-center gap-2 font-mono text-xs whitespace-nowrap text-fg-3"
    >
      {plan}
      <span className="flex h-1 w-12 overflow-hidden rounded-full bg-selected">
        <span className="bg-fg-3" style={{ width: `${pct}%` }} />
      </span>
      {pct}% left
    </span>
  );
}
