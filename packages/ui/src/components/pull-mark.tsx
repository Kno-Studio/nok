import { cn } from "cn";
import {
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  type LucideIcon,
} from "lucide-react";

export type PullMarkState = "open" | "draft" | "merged" | "closed";

const MARKS: Record<PullMarkState, { icon: LucideIcon; label: string; text: string }> = {
  open: { icon: GitPullRequest, label: "Open", text: "text-add-fg" },
  draft: { icon: GitPullRequestDraft, label: "Draft", text: "text-fg-3" },
  merged: { icon: GitMerge, label: "Merged", text: "text-tint-run" },
  closed: { icon: GitPullRequestClosed, label: "Closed", text: "text-danger" },
};

/** Where a pull request stands, in GitHub's own shapes and colours. */
function PullMark({
  state,
  label = false,
  className,
}: {
  state: PullMarkState;
  /** Writes the state after the icon. */
  label?: boolean;
  className?: string;
}) {
  const { icon: Icon, label: name, text } = MARKS[state];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", text, className)}>
      <Icon
        aria-hidden={label ? true : undefined}
        aria-label={label ? undefined : name}
        className="size-3.5"
        strokeWidth={1.75}
      />
      {label && name}
    </span>
  );
}

export { PullMark };
