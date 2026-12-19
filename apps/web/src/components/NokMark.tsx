/** The Nok mark. Inherits colour from text, so it works in light and dark. */
export function NokMark({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="20 20 80 80" role="img" aria-label="Nok">
      <path
        d="M20 20 L50 20 C58 20 57 42 68 42 C79 42 78 20 86 20 L100 20 L100 42 C100 50 100 49 100 60 C100 71 100 70 100 78 L100 100 L70 100 C62 100 63 78 52 78 C41 78 42 100 34 100 L20 100 L20 78 C20 70 20 71 20 60 C20 49 20 50 20 42 Z"
        fill="currentColor"
      />
    </svg>
  );
}
