import { AGENT_IDS, AGENT_NAMES, type AgentId, type Profile } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { Input } from "@nok/ui/components/input";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { Toggle } from "@nok/ui/components/toggle";
import { type FormEvent, useState } from "react";
import { getSession, useNok } from "@/state/session";
import { ui, useUi } from "@/state/ui";
import { Field } from "./Field";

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
  agent: p?.agent ?? "claude",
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
  const session = getSession();
  const [draft, setDraft] = useState(() => toDraft(profile));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(toDraft(profile));
  const edit = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const id = profile?.id ?? "new";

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
      className="flex flex-col border-b border-line py-3"
    >
      <Field label="Name">
        <Input
          id={`${id}-name`}
          aria-label="Name"
          className="w-64"
          value={draft.name}
          maxLength={40}
          onChange={(e) => edit({ name: e.target.value })}
        />
      </Field>
      <Field label="Git identity" hint="Commits from threads in this profile use it.">
        <div className="flex w-64 flex-col gap-1">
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
      </Field>
      <Field label="Preferred agent" hint="New threads start on it.">
        {AGENT_IDS.map((agent) => (
          <Toggle
            key={agent}
            pressed={draft.agent === agent}
            onPressedChange={() => edit({ agent })}
          >
            {AGENT_NAMES[agent]}
          </Toggle>
        ))}
      </Field>
      {profile && (
        <Field label="Memory" hint="Read after GLOBAL.md when a thread in this profile starts.">
          <code className="max-w-64 min-w-0 truncate font-mono text-xs text-fg-3">
            {profile.memoryPath}
          </code>
        </Field>
      )}
      {error && <NoticeRow tone="danger">{error}</NoticeRow>}
      <div className="flex justify-end gap-1 pt-2">
        {profile && profile.id !== "pr_personal" && (
          <Button type="button" variant="ghost" size="sm" onClick={remove}>
            Remove profile
          </Button>
        )}
        {!profile && (
          <Button type="button" variant="ghost" size="sm" onClick={onDone}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={busy || (profile !== undefined && !changed)}>
          {profile ? "Save" : "Create profile"}
        </Button>
      </div>
    </form>
  );
}

export function ProfilesSettings() {
  const profiles = useNok((s) => s.profiles);
  const drafting = useUi((s) => s.profileDraft);
  if (!profiles) return null;
  return (
    <div className="flex flex-col">
      <p className="pb-2 text-sm text-fg-3">
        Each profile has its own spaces, memory and git identity. Swipe the sidebar with two fingers
        to switch, or use the menu at its top.
      </p>
      {profiles.map((profile) => (
        // Keyed by content too, so a save from another window resets the form.
        <ProfileForm key={`${profile.id}-${JSON.stringify(profile)}`} profile={profile} />
      ))}
      {drafting ? (
        <ProfileForm onDone={() => ui.set({ profileDraft: false })} />
      ) : (
        <div className="pt-3">
          <Button variant="ghost" size="sm" onClick={() => ui.set({ profileDraft: true })}>
            New profile
          </Button>
        </div>
      )}
    </div>
  );
}
