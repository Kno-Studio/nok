interface UsageMeterProps {
  plan: string;
  percentLeft: number;
}

/** Provider usage left in the current window, e.g. "Claude Max ▬▬▬ 62% left". */
export function UsageMeter({ plan, percentLeft }: UsageMeterProps) {
  const pct = Math.max(0, Math.min(100, Math.round(percentLeft)));
  return (
    <div
      role="img"
      aria-label={`${plan} usage: ${pct} percent left in this window`}
      className="flex items-center gap-2"
    >
      <span className="font-mono text-meta text-fg-subtle">{plan}</span>
      <span className="flex h-1 w-16 overflow-hidden rounded-full bg-track">
        <span className="bg-ink" style={{ width: `${pct}%` }} />
      </span>
      <span className="font-mono text-meta text-fg-muted">{pct}% left</span>
    </div>
  );
}
