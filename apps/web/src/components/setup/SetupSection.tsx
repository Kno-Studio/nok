import { type ReactNode, useId } from "react";

interface SetupSectionProps {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function SetupSection({ title, hint, action, children }: SetupSectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <div className="flex min-h-row items-center justify-between gap-4">
        <h2 id={id} className="text-xs text-fg-3">
          {title}
        </h2>
        {action}
      </div>
      {hint && <p className="text-sm text-fg-3">{hint}</p>}
      {children}
    </section>
  );
}
