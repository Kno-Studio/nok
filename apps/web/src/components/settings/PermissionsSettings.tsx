import {
  ACCESS_MODES,
  type AllowRule,
  PERMISSION_NAMES,
  type RepoRules,
  type Space,
} from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { Segmented } from "@nok/ui/components/segmented";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { Loading, SkeletonRows } from "@nok/ui/components/skeleton";
import { Switch } from "@nok/ui/components/switch";
import { FolderGit2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useProfileSpaces } from "@/hooks/useProfileSpaces";
import { getSession, useNok } from "@/state/session";
import { SpaceDefaultMode } from "./SpaceDefaultMode";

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
    <SettingGroup title={space.name}>
      <SpaceDefaultMode space={space} />
      <SettingRow
        label="Check changes in the browser"
        hint="The agent tries what it changed before it finishes. This takes longer and uses more of your plan."
        control={
          <Switch
            aria-label={`Check changes to ${space.name} in the browser`}
            checked={space.checkChanges}
            onCheckedChange={(checkChanges) =>
              session.run(session.updateSpace({ spaceId: space.id, checkChanges }))
            }
          />
        }
      />
      {error && (
        <div className="px-4 py-3">
          <NoticeRow tone="danger">{error}</NoticeRow>
        </div>
      )}
      {!repos && !error && (
        <Loading label="Loading folders" className="px-2 py-3">
          <SkeletonRows rows={space.repos.length} icon meta />
        </Loading>
      )}
      {repos?.map((repo) => (
        <SettingRow
          key={repo.path}
          icon={<FolderGit2 strokeWidth={1.75} />}
          label={repo.name}
          hint={<span className="font-mono text-xs break-all">{repo.path}</span>}
          control={
            <>
              <span className="text-sm text-fg-3">{repo.trusted ? "Trusted" : "Not trusted"}</span>
              <Switch
                aria-label={`Trust ${repo.name}`}
                checked={repo.trusted}
                onCheckedChange={(on) => act(session.trustRepo(repo.path, on))}
              />
            </>
          }
        >
          {repo.rules.length > 0 && (
            <ul aria-label={`Always allowed in ${repo.name}`} className="flex flex-wrap gap-2 pl-7">
              {repo.rules.map((rule) => (
                <li
                  key={rule.command}
                  className="flex h-control max-w-full items-center gap-1 rounded-control bg-hover pl-2"
                >
                  <code className="min-w-0 truncate font-mono text-xs text-fg-2">
                    {ruleLabel(rule)}
                  </code>
                  <Button
                    variant="quiet"
                    size="icon-sm"
                    aria-label={`Stop always allowing ${ruleLabel(rule)}`}
                    onClick={() => act(session.removeRule({ repoPath: repo.path, rule }))}
                  >
                    <X className="size-3" strokeWidth={2} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </SettingRow>
      ))}
    </SettingGroup>
  );
}

export function PermissionsSettings() {
  const spaces = useProfileSpaces();
  const mode = useNok((s) => s.defaultPermission);
  if (!spaces) return null;
  return (
    <>
      <SettingGroup>
        <SettingRow
          label="New threads start in"
          hint="Full access counts only where you trust every folder. Elsewhere threads start in Auto."
          control={
            <Segmented
              label="New threads start in"
              options={ACCESS_MODES.map((id) => ({ id, label: PERMISSION_NAMES[id] }))}
              value={mode}
              onChange={getSession().setDefaultPermission}
            />
          }
        />
      </SettingGroup>
      {spaces.length === 0 && (
        <p className="px-1 text-sm text-fg-3">This profile has no spaces yet.</p>
      )}
      {spaces.map((space) => (
        <SpaceRules key={space.id} space={space} />
      ))}
      <p className="px-1 text-sm text-fg-3">
        Full access works once every folder in a space is trusted. To let one command through, pick
        “Always allow in this repo” from an approval’s menu. Those rules are kept in the repo’s{" "}
        <code className="font-mono text-xs">.nok/settings.json</code>, and ones that came with a
        clone only count once you trust it.
      </p>
    </>
  );
}
