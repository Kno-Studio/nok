import { type ReactNode, useId } from "react";

interface SetupSectionProps {
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

/** A quiet label over flat rows, like the start screen's lists. */
export function SetupSection({ title, hint, action, children }: SetupSectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <div className="flex min-h-row items-center justify-between gap-4 px-2">
        <h2 id={id} className="text-xs text-fg-3">
          {title}
        </h2>
        {action}
      </div>
      {hint && <p className="px-2 pb-1 text-sm text-fg-3">{hint}</p>}
      {children}
    </section>
  );
}
