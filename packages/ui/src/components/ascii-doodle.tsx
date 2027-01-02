import { cn } from "cn";
import { useEffect, useState } from "react";
import { prefersCalm } from "../lib/motion";

const ms = { cat: 1_100, coffee: 700, sprout: 1_600 };
const DOODLES = {
  cat: [
    ' /\\_/\\     \n( -.- )    \n o_(")(")  ',
    ' /\\_/\\  z  \n( -.- )    \n o_(")(")  ',
    ' /\\_/\\   z \n( -.- ) z  \n o_(")(")  ',
    ' /\\_/\\  z Z\n( -.- )    \n o_(")(")  ',
  ],
  coffee: [
    "  ( (    \n   ) )   \n |~~~~|) \n  \\__/   ",
    "   ) )   \n  ( (    \n |~~~~|) \n  \\__/   ",
  ],
  sprout: [
    "       \n       \n   .   \n \\___/ ",
    "       \n   ,   \n   |   \n \\___/ ",
    "       \n  \\|   \n   |   \n \\___/ ",
    "   *   \n  \\|/  \n   |   \n \\___/ ",
  ],
};
type DoodleName = keyof typeof DOODLES;

/** A small drawing for a screen with nothing on it. */
function AsciiDoodle({ name, className }: { name: DoodleName; className?: string }) {
  const frames = DOODLES[name];
  const [at, setAt] = useState(frames.length - 1);
  useEffect(() => {
    if (prefersCalm()) return;
    const timer = setInterval(() => setAt((n) => (n + 1) % frames.length), ms[name]);
    return () => clearInterval(timer);
  }, [name, frames]);
  return (
    <pre
      data-slot="ascii-doodle"
      aria-hidden="true"
      className={cn(
        "pb-2 text-left font-mono text-xs leading-tight text-fg-3 select-none",
        className,
      )}
    >
      {frames[at]}
    </pre>
  );
}

export { AsciiDoodle, type DoodleName };
