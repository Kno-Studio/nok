import { MARK } from "@nok/tokens";

export function NokMark({ size = 16 }: { size?: number }) {
  return (
    <svg
      className="shrink-0 text-fg"
      width={size}
      height={size}
      viewBox="20 20 80 80"
      role="img"
      aria-label="Nok"
    >
      <path d={MARK} fill="currentColor" />
    </svg>
  );
}
