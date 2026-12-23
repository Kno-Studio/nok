import { changeCount, type ThreadState } from "@nok/client-runtime";
import { type AgentId, agentName, PERMISSION_NAMES, turnMode } from "@nok/contracts";
import { LineCounts } from "@nok/ui/components/line-counts";
import { Meter } from "@nok/ui/components/meter";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { agentIds, liveWindows, planName } from "@/lib/agents";
import { changeTotals } from "@/lib/change-totals";
import { clock, day, until } from "@/lib/time";
import { getSession, useNok } from "@/state/session";
import { showThread } from "@/state/ui";

const count = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
const total = (t: ThreadState) => t.tokens.input + t.tokens.output;

export function UsageSettings() {
  const open = useNok((s) => (s.activeThreadId ? s.threads.byId[s.activeThreadId] : undefined));
  const agents = useNok((s) => s.agents);
  return (
    <>
      {agentIds(agents)
        .filter((id) => agents?.[id]?.reportsLimits)
        .map((agent) => (
          <PlanUsage key={agent} agent={agent} />
        ))}
      {open && <ThreadDetails thread={open} />}
      <TopThreads />
    </>
  );
}

function PlanUsage({ agent }: { agent: AgentId }) {
  const plan = useNok((s) => planName(s.agents, agent));
  const reported = useNok((s) => s.threads.usage[agent]);
  const windows = liveWindows(reported);
  return (
    <SettingGroup title={plan}>
      {windows.length === 0 ? (
        <SettingRow
          label="Nothing reported yet"
          hint={`${agentName(agent)} says how much is left while it works, so this fills in after a turn.`}
        />
      ) : (
        windows.map((w) => {
          const left = 100 - (w.usedPercent ?? 0);
          const name = w.window
            ? `${w.window[0]?.toUpperCase()}${w.window.slice(1)} limit`
            : "Limit";
          return (
            <SettingRow
              key={w.window}
              label={name}
              hint={
                w.resetsAt
                  ? `Resets ${day(w.resetsAt)} at ${clock(w.resetsAt)}, in ${until(w.resetsAt)}.`
                  : undefined
              }
              control={<span className="font-mono text-sm text-fg">{Math.round(left)}% left</span>}
            >
              <Meter label={`${agentName(agent)} ${name}`} left={left} className="h-1.5" />
            </SettingRow>
          );
        })
      )}
    </SettingGroup>
  );
}

function ThreadDetails({ thread }: { thread: ThreadState }) {
  const model = useNok(
    (s) => s.agents?.[thread.agent]?.models.find((m) => m.id === thread.model)?.label,
  );
  const changes = changeTotals(thread.changes ?? []);
  const rows = [
    ["Agent", agentName(thread.agent)],
    ["Model", thread.model === "default" ? "Default" : (model ?? thread.model)],
    ["Permissions", PERMISSION_NAMES[turnMode(thread)]],
    ["Works in", thread.mode === "worktree" ? "Its own worktree" : "Your checkout"],
    ["Repos", thread.repos.map((r) => r.name).join(", ")],
  ].filter(([, value]) => value);
  return (
    <SettingGroup title="This thread" hint={thread.title}>
      <SettingRow
        label="Tokens"
        hint="Input includes what the agent read again from its cache."
        control={
          <span className="font-mono text-sm text-fg">
            {count.format(thread.tokens.input)} in · {count.format(thread.tokens.output)} out
          </span>
        }
      />
      {changeCount(thread) > 0 && (
        <SettingRow
          label="Uncommitted changes"
          control={
            <>
              <span className="text-sm text-fg-2">
                {changes.files} {changes.files === 1 ? "file" : "files"}
              </span>
              <LineCounts {...changes} />
            </>
          }
        />
      )}
      {rows.map(([label, value]) => (
        <SettingRow
          key={label}
          label={label}
          control={<span className="truncate text-sm text-fg-2">{value}</span>}
        />
      ))}
    </SettingGroup>
  );
}

function TopThreads() {
  const threads = useNok((s) => s.threads);
  const spaces = useNok((s) => s.spaces);
  const top = Object.values(threads.byId)
    .filter((t) => total(t) > 0 && spaces?.some((s) => s.id === t.spaceId))
    .sort((a, b) => total(b) - total(a))
    .slice(0, 5);
  if (top.length === 0) return null;
  return (
    <SettingGroup title="Most tokens">
      {top.map((thread) => (
        <button
          key={thread.id}
          type="button"
          onClick={() => {
            showThread();
            getSession().openThread(thread.id);
          }}
          className="flex h-header items-center gap-3 px-4 text-left text-sm outline-none hover:bg-hover focus-visible:bg-hover"
        >
          <span className="min-w-0 flex-1 truncate text-fg">{thread.title}</span>
          <span className="shrink-0 text-fg-3">
            {spaces?.find((s) => s.id === thread.spaceId)?.name}
          </span>
          <span className="w-16 shrink-0 text-right font-mono text-xs text-fg-2">
            {count.format(total(thread))}
          </span>
        </button>
      ))}
    </SettingGroup>
  );
}
