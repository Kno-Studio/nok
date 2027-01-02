import { Button } from "@nok/ui/components/button";
import { Segmented } from "@nok/ui/components/segmented";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { toast } from "@nok/ui/components/sonner";
import { Switch } from "@nok/ui/components/switch";
import { useState } from "react";
import { EDITOR_NAMES, useEditors } from "@/components/workbench/files/OpenInEditor";
import { SOUND_KEY, soundOn } from "@/hooks/useAttention";
import {
  disableNotifications,
  enableNotifications,
  notificationsOn,
} from "@/hooks/useSystemNotifications";
import { readDebugInfo } from "@/state/debug-info";
import { setEditor, ui, useUi } from "@/state/ui";

async function copyDebugInfo() {
  const text = await readDebugInfo();
  try {
    await navigator.clipboard.writeText(text);
    toast("Debug info copied");
  } catch {
    toast("Couldn't copy debug info");
  }
}

export function GeneralSettings() {
  const [sound, setSound] = useState(soundOn);
  const [notify, setNotify] = useState(notificationsOn);
  return (
    <>
      <Editor />
      <SettingGroup title="When Nok is in the background">
        <SettingRow
          label="System notifications"
          hint="A thread needs approval, finished or failed."
          control={
            <Switch
              aria-label="System notifications"
              checked={notify}
              onCheckedChange={(on) => {
                setNotify(on);
                if (!on) {
                  disableNotifications();
                  return;
                }
                void enableNotifications().then((granted) => {
                  if (!granted) toast("Allow notifications for this page in your browser.");
                });
              }}
            />
          }
        />
        <SettingRow
          label="Approval sound"
          hint="A short chime when a thread needs approval."
          control={
            <Switch
              aria-label="Approval sound"
              checked={sound}
              onCheckedChange={(on) => {
                setSound(on);
                localStorage.setItem(SOUND_KEY, on ? "on" : "off");
              }}
            />
          }
        />
      </SettingGroup>
      <SettingGroup title="Help">
        <SettingRow
          label="Welcome"
          hint="Agents, theme, layout and recent sessions, page by page."
          control={
            <Button variant="soft" onClick={() => ui.set({ view: "welcome", settingsOpen: false })}>
              Show again
            </Button>
          }
        />
        <SettingRow
          label="Feedback"
          hint="Something broken or missing? It opens as an issue on GitHub."
          control={
            <Button variant="soft" onClick={() => ui.set({ feedbackOpen: true })}>
              Send feedback
            </Button>
          }
        />
        <SettingRow
          label="Debug info"
          hint="Versions and agent status, for a bug report. No paths."
          control={
            <Button variant="soft" onClick={() => void copyDebugInfo()}>
              Copy
            </Button>
          }
        />
      </SettingGroup>
    </>
  );
}

function Editor() {
  const editors = useEditors();
  const chosen = useUi((s) => s.editor);
  if (editors === null) return null;
  const current = chosen && editors.includes(chosen) ? chosen : (editors[0] ?? null);
  return (
    <SettingGroup title="Files">
      <SettingRow
        label="Open files in"
        hint={
          editors.length === 0 ? "No VS Code, Cursor or Zed command found on your PATH." : undefined
        }
        control={
          editors.length > 0 && (
            <Segmented
              label="Open files in"
              options={editors.map((id) => ({ id, label: EDITOR_NAMES[id] }))}
              value={current}
              onChange={setEditor}
            />
          )
        }
      />
    </SettingGroup>
  );
}
