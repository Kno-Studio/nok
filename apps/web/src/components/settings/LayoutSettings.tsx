import { Button } from "@nok/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@nok/ui/components/dropdown-menu";
import { Input } from "@nok/ui/components/input";
import { LayoutPicker, MapIcons, MapLines } from "@nok/ui/components/layout-picker";
import { Segmented } from "@nok/ui/components/segmented";
import { SettingGroup, SettingRow } from "@nok/ui/components/setting-group";
import { toast } from "@nok/ui/components/sonner";
import { MoreHorizontal, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { paneById } from "@/lib/layout";
import { type LayoutPreset, PRESETS } from "@/lib/layout-presets";
import { inOrder, TOOL_INFO } from "@/lib/tools";
import {
  applyPreset,
  deletePreset,
  editPreset,
  getLayout,
  savePreset,
  setSidebarSide,
  useLayout,
} from "@/state/layout";
import { LayoutBoard } from "./LayoutBoard";
import { arrangePreview, mapPanes } from "./layout-map";

const SIDES: { id: "left" | "right"; label: string }[] = [
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
];

const preview = ({ layout }: LayoutPreset) =>
  mapPanes(arrangePreview(layout)).map((pane) => ({
    ...pane,
    content:
      pane.kind === "tools" ? (
        <MapIcons>
          {inOrder(paneById(layout, pane.id)?.tools ?? []).map((tool) => {
            const { icon: Icon } = TOOL_INFO[tool];
            return <Icon key={tool} strokeWidth={1.75} />;
          })}
        </MapIcons>
      ) : (
        <MapLines kind={pane.kind} />
      ),
  }));

/** Names a preset: Enter keeps it, Escape doesn't. */
function NameField({
  initial = "",
  action,
  onSave,
  onCancel,
}: {
  initial?: string;
  action: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial);
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave(name.trim());
      }}
    >
      <Input
        autoFocus
        aria-label="Preset name"
        placeholder="Preset name"
        maxLength={40}
        value={name}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        }}
      />
      <Button type="submit" disabled={!name.trim()}>
        {action}
      </Button>
      <Button variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}

function PresetMenu({ preset, onRename }: { preset: LayoutPreset; onRename: () => void }) {
  const remove = () => {
    const undo = deletePreset(preset.id);
    toast(`Deleted “${preset.name}”`, { action: { label: "Undo", onClick: undo } });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="quiet" size="icon-sm" aria-label={`${preset.name} options`}>
            <MoreHorizontal className="size-4" strokeWidth={1.75} />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-auto" finalFocus={false}>
        <DropdownMenuItem onClick={() => editPreset(preset.id, { layout: getLayout() })}>
          <RefreshCw /> Update to current layout
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onRename}>
          <Pencil /> Rename
        </DropdownMenuItem>
        <DropdownMenuItem onClick={remove}>
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function LayoutSettings() {
  const presetId = useLayout((s) => s.presetId);
  const saved = useLayout((s) => s.saved);
  const side = useLayout((s) => s.current.sidebar.side);
  const [naming, setNaming] = useState<"new" | LayoutPreset | null>(null);

  const choose = (id: string) => {
    const preset = [...PRESETS, ...saved].find((p) => p.id === id);
    if (preset) applyPreset(preset);
  };

  return (
    <>
      <SettingGroup
        title="Your layout"
        hint="Drag a pane or a single tool to a side, onto another pane, or to the middle."
        action={
          naming === null && (
            <Button variant="soft" onClick={() => setNaming("new")}>
              Save as preset
            </Button>
          )
        }
      >
        {naming !== null && (
          <div className="p-3">
            <NameField
              key={naming === "new" ? "new" : naming.id}
              initial={naming === "new" ? "" : naming.name}
              action={naming === "new" ? "Save" : "Rename"}
              onCancel={() => setNaming(null)}
              onSave={(name) => {
                if (naming === "new") savePreset(name);
                else editPreset(naming.id, { name });
                setNaming(null);
              }}
            />
          </div>
        )}
        <div className="p-4">
          <LayoutBoard />
        </div>
        <SettingRow
          label="Sidebar"
          hint="The other panes turn around with it."
          control={
            <Segmented label="Sidebar" options={SIDES} value={side} onChange={setSidebarSide} />
          }
        />
      </SettingGroup>
      {saved.length > 0 && (
        <SettingGroup title="Your presets">
          <div className="p-4">
            <LayoutPicker
              label="Your presets"
              value={presetId}
              onChange={choose}
              options={saved.map((preset) => ({
                id: preset.id,
                name: preset.name,
                panes: preview(preset),
                action: <PresetMenu preset={preset} onRename={() => setNaming(preset)} />,
              }))}
            />
          </div>
        </SettingGroup>
      )}
      <SettingGroup title="Presets">
        <div className="p-4">
          <LayoutPicker
            label="Presets"
            value={presetId}
            onChange={choose}
            options={PRESETS.map((preset) => ({
              id: preset.id,
              name: preset.name,
              panes: preview(preset),
            }))}
          />
        </div>
      </SettingGroup>
    </>
  );
}
