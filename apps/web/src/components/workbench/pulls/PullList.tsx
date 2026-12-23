import type { PullRequest } from "@nok/contracts";
import { PullRow } from "@nok/ui/components/pull-row";
import { openInBrowser } from "@/lib/open-link";
import { age, fullTime } from "@/lib/time";

/** Pull requests in a row each. Clicking one opens it on GitHub. */
export function PullList({ pulls, ages = false }: { pulls: PullRequest[]; ages?: boolean }) {
  return pulls.map((p) => (
    <PullRow
      key={p.url}
      state={p.state}
      title={p.title}
      place={`${p.repo} #${p.number}`}
      checks={p.checks}
      additions={p.additions}
      deletions={p.deletions}
      onClick={() => openInBrowser(p.url)}
      trailing={
        ages && (
          <span className="shrink-0 font-mono text-xs text-fg-3" title={fullTime(p.updatedAt)}>
            {age(p.updatedAt)}
          </span>
        )
      }
    />
  ));
}
