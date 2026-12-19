import { cn } from "cn";
import type { Profile } from "@/lib/demo";

interface ProfileDotsProps {
  profiles: Profile[];
  activeIndex: number;
  onSelect: (index: number) => void;
}

/** Page dots under the profiles: the current one is a 16px pill, the rest 6px dots. */
export function ProfileDots({ profiles, activeIndex, onSelect }: ProfileDotsProps) {
  return (
    <div className="flex justify-center pb-2">
      {profiles.map((profile, i) => (
        <button
          key={profile.id}
          type="button"
          aria-label={
            i === activeIndex ? `${profile.name} profile, current` : `${profile.name} profile`
          }
          aria-pressed={i === activeIndex}
          onClick={() => onSelect(i)}
          className="flex size-5.5 items-center justify-center rounded-control"
        >
          <span
            className={cn(
              "h-1.5 rounded-full transition-[width,background-color] duration-200 ease-nok",
              i === activeIndex ? "w-4 bg-ink" : "w-1.5 bg-dot-off",
            )}
          />
        </button>
      ))}
    </div>
  );
}
