import type { AgentSkill } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { Checkbox } from "@nok/ui/components/checkbox";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { useState } from "react";
import { AGENT_APPS } from "@/lib/agents";
import { getSession } from "@/state/session";

interface SkillImportProps {
  skills: AgentSkill[];
  onImported: (skills: AgentSkill[]) => void;
}

/** The agents' own skills. Nothing is copied until it's ticked and imported. */
export function SkillImport({ skills, onImported }: SkillImportProps) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (path: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(path);
    else next.delete(path);
    setChosen(next);
  };
  const importChosen = () => {
    setBusy(true);
    setError(null);
    getSession()
      .request("skills.import", { paths: [...chosen] })
      .then(
        (r) => {
          setChosen(new Set());
          onImported(r.skills);
        },
        (err: Error) => setError(err.message),
      )
      .finally(() => setBusy(false));
  };

  return (
    <>
      <ul className="flex max-h-60 flex-col overflow-y-auto">
        {skills.map((skill) => (
          <li key={skill.path}>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: Checkbox renders the control. */}
            <label className="flex h-row items-center gap-2 rounded-row px-2 text-sm transition-colors hover:bg-hover">
              <Checkbox
                checked={skill.imported || chosen.has(skill.path)}
                disabled={skill.imported || busy}
                onCheckedChange={(on) => toggle(skill.path, on)}
              />
              <span className="shrink-0 text-fg-2">{skill.name}</span>
              <span className="min-w-0 flex-1" />
              <span className="shrink-0 text-xs text-fg-3">
                {skill.imported ? "Copied" : AGENT_APPS[skill.agent]}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {(error || chosen.size > 0) && (
        <div className="flex items-center gap-2 px-2 pt-1">
          {error && <NoticeRow tone="danger">{error}</NoticeRow>}
          {chosen.size > 0 && (
            <Button variant="soft" disabled={busy} onClick={importChosen}>
              {busy ? "Copying…" : `Copy ${chosen.size} ${chosen.size === 1 ? "skill" : "skills"}`}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
