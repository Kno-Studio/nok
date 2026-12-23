import { CommitRef, CommitRow } from "@nok/ui/components/commit-row";
import { Cloud, GitBranch, Tag } from "lucide-react";
import { memo } from "react";
import { type GraphRow, refLabels } from "@/lib/commit-graph";
import { age, fullTime } from "@/lib/time";

const MAX_REFS = 2;

export const CommitItem = memo(function CommitItem({
  row,
  open,
  onToggle,
}: {
  row: GraphRow;
  open: boolean;
  onToggle: (sha: string) => void;
}) {
  const { commit, below: _, ...graph } = row;
  const labels = refLabels(commit.refs);
  const hidden = labels.slice(MAX_REFS);
  return (
    <CommitRow
      {...graph}
      merge={commit.parents.length > 1}
      head={commit.head}
      aria-expanded={open}
      title={commit.subject}
      onClick={() => onToggle(commit.sha)}
      refs={
        <>
          {labels.slice(0, MAX_REFS).map(({ name, kind, pushed }) => (
            <CommitRef
              key={`${kind}:${name}`}
              color={row.color}
              title={pushed ? `${name}, also on the remote` : name}
            >
              {kind === "branch" && <GitBranch aria-hidden="true" />}
              {kind === "tag" && <Tag aria-hidden="true" />}
              <span className="truncate">{name}</span>
              {(kind === "remote" || pushed) && <Cloud aria-hidden="true" />}
            </CommitRef>
          ))}
          {hidden.length > 0 && (
            <CommitRef color={row.color} title={hidden.map((l) => l.name).join("\n")}>
              +{hidden.length}
            </CommitRef>
          )}
        </>
      }
      trailing={
        <span className="shrink-0 font-mono text-xs text-fg-3" title={fullTime(commit.at)}>
          {age(commit.at)}
        </span>
      }
    >
      {commit.subject}
    </CommitRow>
  );
});
