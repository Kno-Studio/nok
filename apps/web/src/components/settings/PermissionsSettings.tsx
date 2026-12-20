import type { AllowRule, RepoRules, Space } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { Toggle } from "@nok/ui/components/toggle";
import { useCallback, useEffect, useState } from "react";
import { useProfileSpaces } from "@/hooks/useProfileSpaces";
import { getSession } from "@/state/session";
import { Field } from "./Field";

const ruleLabel = (rule: AllowRule) =>
  rule.command.startsWith("prefix:") ? `${rule.command.slice("prefix:".length)} …` : rule.command;

function SpaceRules({ space }: { space: Space }) {
  const session = getSession();
  const [repos, setRepos] = useState<RepoRules[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Trust changes arrive as a new space object, which reloads the rules too.
  const load = useCallback(
    () => session.listRules(space.id).then(setRepos, (err: Error) => setError(err.message)),
    [session, space],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const act = (p: Promise<unknown>) => {
    setError(null);
    p.then(load, (err: Error) => setError(err.message));
  };

  return (
    <section aria-label={space.name} className="flex flex-col border-b border-line py-3">
      <h3 className="text-sm font-semibold text-fg">{space.name}</h3>
      {error && <NoticeRow tone="danger">{error}</NoticeRow>}
      {repos?.map((repo) => (
        <div key={repo.path} className="flex flex-col">
          <Field
            label={repo.name}
            hint={
              repo.trusted ? (
                "Full access can be used here."
              ) : (
                <span className="break-all">{repo.path}</span>
              )
            }
          >
            <Toggle
              pressed={repo.trusted}
              onPressedChange={(on) => act(session.trustRepo(repo.path, on))}
            >
              {repo.trusted ? "Trusted" : "Trust"}
            </Toggle>
          </Field>
          {repo.rules.length === 0 ? (
            <p className="pb-2 text-sm text-fg-3">
              No always-allow rules. Choose “Always allow in this repo” on a command approval to add
              one.
            </p>
          ) : (
            <ul aria-label={`Always allowed in ${repo.name}`} className="flex flex-col pb-2">
              {repo.rules.map((rule) => (
                <li key={rule.command} className="flex h-row items-center gap-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-sm text-ink">
                    {ruleLabel(rule)}
                  </code>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => act(session.removeRule({ repoPath: repo.path, rule }))}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}

export function PermissionsSettings() {
  const spaces = useProfileSpaces();
  if (!spaces) return null;
  return (
    <div className="flex flex-col">
      <p className="pb-2 text-sm text-fg-3">
        Always-allow rules live in each repo’s <code className="font-mono">.nok/settings.json</code>
        . Rules a repo was cloned with only count once you trust it. Full access is only offered
        when every repo in a space is trusted.
      </p>
      {spaces.length === 0 && <p className="text-sm text-fg-3">This profile has no spaces yet.</p>}
      {spaces.map((space) => (
        <SpaceRules key={space.id} space={space} />
      ))}
    </div>
  );
}
