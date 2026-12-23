import { type AgentId, agentName, DEFAULT_AGENT, type Profile } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { Input } from "@nok/ui/components/input";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { Reveal } from "@nok/ui/components/reveal";
import { Segmented } from "@nok/ui/components/segmented";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { cn } from "cn";
import { ChevronRight, Plus, UserRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import { agentIds } from "@/lib/agents";
import { getSession, useNok } from "@/state/session";
import { ui, useUi } from "@/state/ui";

interface Draft {
  name: string;
  gitName: string;
  gitEmail: string;
  agent: AgentId;
}

const toDraft = (p?: Profile): Draft => ({
  name: p?.name ?? "",
  gitName: p?.git?.name ?? "",
  gitEmail: p?.git?.email ?? "",
  agent: p?.agent ?? DEFAULT_AGENT,
});

/** Both git fields or neither: half an identity would commit as a mix of two people. */
function gitOf(d: Draft) {
  const name = d.gitName.trim();
  const email = d.gitEmail.trim();
  if (!name && !email) return { git: null };
  if (!name || !email) return { error: "Give both a git name and email, or neither." };
  return { git: { name, email } };
}

function ProfileForm({ profile, onDone }: { profile?: Profile; onDone?: () => void }) {
  const agents = useNok((s) => s.agents);
  const session = getSession();
  const [draft, setDraft] = useState(() => toDraft(profile));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(toDraft(profile));
  const edit = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const git = gitOf(draft);
    if ("error" in git) return setError(git.error ?? null);
    const name = draft.name.trim();
    if (!name) return setError("Give the profile a name.");
    setBusy(true);
    setError(null);
    const saved = profile
      ? session.updateProfile({ profileId: profile.id, name, git: git.git, agent: draft.agent })
      : session.createProfile({ name, git: git.git, agent: draft.agent });
    saved
      .then(
        () => onDone?.(),
        (err: Error) => setError(err.message),
      )
      .finally(() => setBusy(false));
  };

  const remove = () => {
    if (!profile) return;
    setError(null);
    session.removeProfile(profile.id).catch((err: Error) => setError(err.message));
  };

  return (
    <form
      onSubmit={submit}
      aria-label={profile ? `Profile ${profile.name}` : "New profile"}
      className="flex flex-col divide-y divide-line"
    >
      <SettingRow
        label="Name"
        control={
          <Input
            aria-label="Name"
            className="w-64"
            value={draft.name}
            maxLength={40}
            onChange={(e) => edit({ name: e.target.value })}
          />
        }
      />
      <SettingRow
        label="Git identity"
        hint="Commits from this profile’s threads use it."
        control={
          <div className="flex w-64 flex-col gap-2">
            <Input
              aria-label="Git name"
              placeholder="Name"
              value={draft.gitName}
              onChange={(e) => edit({ gitName: e.target.value })}
            />
            <Input
              aria-label="Git email"
              type="email"
              placeholder="Email"
              value={draft.gitEmail}
              onChange={(e) => edit({ gitEmail: e.target.value })}
            />
          </div>
        }
      />
      <SettingRow
        label="Preferred agent"
        hint="New threads start on it."
        control={
          <Segmented
            label="Preferred agent"
            options={agentIds(agents).map((id) => ({ id, label: agentName(id) }))}
            value={draft.agent}
            onChange={(agent) => edit({ agent })}
          />
        }
      />
      {profile && (
        <SettingRow
          label="Memory"
          hint="Read after GLOBAL.md when a thread starts."
          control={
            <code className="max-w-64 min-w-0 truncate font-mono text-xs text-fg-3">
              {profile.memoryPath}
            </code>
          }
        />
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3">
        {error && <NoticeRow tone="danger">{error}</NoticeRow>}
        {profile && profile.id !== "pr_personal" && (
          <Button type="button" variant="ghost" className="mr-auto text-danger" onClick={remove}>
            Remove profile
          </Button>
        )}
        {!profile && (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy || (profile !== undefined && !changed)}>
          {profile ? "Save" : "Create profile"}
        </Button>
      </div>
    </form>
  );
}

function ProfileItem({ profile }: { profile: Profile }) {
  const [open, setOpen] = useState(false);
  const agent = agentName(profile.agent);
  return (
    <div className="flex flex-col divide-y divide-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-3 px-4 py-3 text-left text-sm outline-none hover:bg-hover focus-visible:bg-hover"
      >
        <UserRound aria-hidden="true" className="size-4 text-fg-3" strokeWidth={1.75} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-fg">{profile.name}</span>
          <span className="truncate text-fg-3">
            {profile.git ? `Commits as ${profile.git.email}` : "Your usual git identity"} · {agent}
          </span>
        </span>
        <ChevronRight
          aria-hidden="true"
          className={cn("size-4 text-fg-3 transition-transform", open && "rotate-90")}
          strokeWidth={1.75}
        />
      </button>
      <Reveal open={open}>
        {/* Keyed by content, so a save from another window resets the form. */}
        <ProfileForm key={JSON.stringify(profile)} profile={profile} />
      </Reveal>
    </div>
  );
}

export function ProfilesSettings() {
  const profiles = useNok((s) => s.profiles);
  const drafting = useUi((s) => s.profileDraft);
  if (!profiles) return null;
  return (
    <>
      {drafting && (
        <SettingGroup title="New profile">
          <ProfileForm onDone={() => ui.set({ profileDraft: false })} />
        </SettingGroup>
      )}
      <SettingGroup
        title="Your profiles"
        action={
          !drafting && (
            <Button variant="ghost" onClick={() => ui.set({ profileDraft: true })}>
              <Plus className="size-3.5" strokeWidth={1.75} />
              New profile
            </Button>
          )
        }
      >
        {profiles.map((profile) => (
          <ProfileItem key={profile.id} profile={profile} />
        ))}
      </SettingGroup>
    </>
  );
}
