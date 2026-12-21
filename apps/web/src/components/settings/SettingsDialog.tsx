import { desktopBridge } from "@nok/client-runtime";
import { PROTOCOL_VERSION } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@nok/ui/components/dialog";
import { Kbd } from "@nok/ui/components/kbd";
import { SidebarRow } from "@nok/ui/components/sidebar-row";
import { toast } from "@nok/ui/components/sonner";
import { Toggle } from "@nok/ui/components/toggle";
import { Bot, Keyboard, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react";
import { type ReactNode, useState } from "react";
import { AgentRow } from "@/components/setup/AgentRow";
import { CheckAgents } from "@/components/setup/CheckAgents";
import { EDITOR_NAMES, useEditors } from "@/components/workbench/files/OpenInEditor";
import { SOUND_KEY, soundOn } from "@/hooks/useAttention";
import {
  disableNotifications,
  enableNotifications,
  notificationsOn,
} from "@/hooks/useSystemNotifications";
import { formatDebugInfo } from "@/lib/debug-info";
import { keyLabels, SHORTCUTS } from "@/shortcuts/registry";
import { getSession, useNok } from "@/state/session";
import { type SettingsSection, setEditor, setTheme, type Theme, ui, useUi } from "@/state/ui";
import { Field } from "./Field";
import { PermissionsSettings } from "./PermissionsSettings";
import { ProfilesSettings } from "./ProfilesSettings";

const SECTIONS: { id: SettingsSection; label: string; icon: ReactNode }[] = [
  { id: "general", label: "General", icon: <SlidersHorizontal /> },
  { id: "profiles", label: "Profiles", icon: <UserRound /> },
  { id: "permissions", label: "Permissions", icon: <ShieldCheck /> },
  { id: "agents", label: "Agents", icon: <Bot /> },
  { id: "shortcuts", label: "Shortcuts", icon: <Keyboard /> },
];

async function copyDebugInfo() {
  const session = getSession();
  const { status, agents } = session.getState();
  const daemon = await session
    .request("hello", { client: "web" })
    .then((r) => ({ version: r.daemonVersion, protocol: PROTOCOL_VERSION }))
    .catch(() => null);
  const text = formatDebugInfo({
    app: desktopBridge()?.app ?? null,
    browser: navigator.userAgent,
    daemon,
    connection: status,
    agents,
  });
  try {
    await navigator.clipboard.writeText(text);
    toast("Debug info copied");
  } catch {
    toast("Couldn't copy debug info");
  }
}

function General() {
  const theme = useUi((s) => s.theme);
  const [sound, setSound] = useState(soundOn);
  const [notify, setNotify] = useState(notificationsOn);
  const themes: { id: Theme; label: string }[] = [
    { id: "system", label: "System" },
    { id: "light", label: "Light" },
    { id: "dark", label: "Dark" },
  ];
  return (
    <>
      <Field label="Theme">
        {themes.map((t) => (
          <Toggle key={t.id} pressed={theme === t.id} onPressedChange={() => setTheme(t.id)}>
            {t.label}
          </Toggle>
        ))}
      </Field>
      <Field
        label="Approval sound"
        hint="A short chime when a thread needs approval and Nok is in the background."
      >
        <Toggle
          pressed={sound}
          onPressedChange={(on) => {
            setSound(on);
            localStorage.setItem(SOUND_KEY, on ? "on" : "off");
          }}
        >
          {sound ? "On" : "Off"}
        </Toggle>
      </Field>
      <Editor />
      <Field
        label="System notifications"
        hint="When Nok isn't focused: a thread needs approval, finished or failed."
      >
        <Toggle
          pressed={notify}
          onPressedChange={(on) => {
            setNotify(on);
            if (!on) {
              disableNotifications();
              return;
            }
            void enableNotifications().then((granted) => {
              if (!granted) toast("Allow notifications for this page in your browser.");
            });
          }}
        >
          {notify ? "On" : "Off"}
        </Toggle>
      </Field>
      <Field label="Debug info" hint="Versions and agent status, for a bug report. No paths.">
        <Button variant="ghost" onClick={() => void copyDebugInfo()}>
          Copy debug info
        </Button>
      </Field>
    </>
  );
}

function Editor() {
  const editors = useEditors();
  const chosen = useUi((s) => s.editor);
  if (editors === null) return null;
  const current = chosen && editors.includes(chosen) ? chosen : editors[0];
  return (
    <Field
      label="Open files in"
      hint={
        editors.length === 0 ? "No VS Code, Cursor or Zed command found on your PATH." : undefined
      }
    >
      {editors.map((id) => (
        <Toggle key={id} pressed={current === id} onPressedChange={() => setEditor(id)}>
          {EDITOR_NAMES[id]}
        </Toggle>
      ))}
    </Field>
  );
}

function Agents() {
  const agents = useNok((s) => s.agents);
  return (
    <>
      <div className="flex flex-col gap-3 py-2">
        <AgentRow name="Claude Code" agent={agents?.claude ?? null} />
        <AgentRow name="Codex" agent={agents?.codex ?? null} />
      </div>
      <Field label="Status" hint="After installing or signing in to an agent.">
        <CheckAgents />
      </Field>
      <Field label="Setup" hint="See recent sessions, repo instructions and skills again.">
        <Button variant="ghost" onClick={() => ui.set({ view: "setup", settingsOpen: false })}>
          Open setup
        </Button>
      </Field>
    </>
  );
}

function Shortcuts() {
  return (
    <dl className="flex flex-col">
      {SHORTCUTS.map((s) => (
        <div key={s.id} className="flex h-row items-center justify-between">
          <dt className="text-sm text-fg-2">{s.label}</dt>
          <dd className="flex gap-1">
            {keyLabels(s.keys).map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Settings over whatever you were doing. Its size is fixed, so sections don't move it. */
export function SettingsDialog() {
  const open = useUi((s) => s.settingsOpen);
  const section = useUi((s) => s.settingsSection);
  const current = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0];
  return (
    <Dialog open={open} onOpenChange={(settingsOpen) => ui.set({ settingsOpen })}>
      <DialogContent className="h-[min(640px,calc(100vh-96px))] w-[min(880px,calc(100vw-48px))] flex-row gap-0 overflow-hidden p-0">
        <nav aria-label="Settings" className="flex w-48 shrink-0 flex-col gap-px bg-canvas p-2">
          <span className="px-2 pt-2 pb-3 text-xs text-fg-3">Settings</span>
          {SECTIONS.map((s) => (
            <SidebarRow
              key={s.id}
              icon={s.icon}
              label={s.label}
              active={s.id === section}
              onClick={() => ui.set({ settingsSection: s.id })}
            />
          ))}
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <DialogTitle className="shrink-0 px-6 pt-4 pb-3">{current?.label}</DialogTitle>
          <DialogDescription className="sr-only">Nok’s settings.</DialogDescription>
          <div key={section} className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
            {section === "general" && <General />}
            {section === "profiles" && <ProfilesSettings />}
            {section === "permissions" && <PermissionsSettings />}
            {section === "agents" && <Agents />}
            {section === "shortcuts" && <Shortcuts />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
