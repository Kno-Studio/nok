import { LayoutPicker, MapIcons, MapLines } from "@nok/ui/components/layout-picker";
import { paneById } from "@/lib/layout";
import { type LayoutPreset, PRESETS } from "@/lib/layout-presets";
import { inOrder, TOOL_INFO } from "@/lib/tools";
import { applyPreset, useLayout } from "@/state/layout";
import { arrangePreview, mapPanes } from "./layout-map";

export const presetPanes = ({ layout }: LayoutPreset) =>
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

/** The built-in layouts. */
export function PresetPicker() {
  const presetId = useLayout((s) => s.presetId);
  return (
    <LayoutPicker
      label="Presets"
      value={presetId}
      onChange={(id) => {
        const preset = PRESETS.find((p) => p.id === id);
        if (preset) applyPreset(preset);
      }}
      options={PRESETS.map((preset) => ({
        id: preset.id,
        name: preset.name,
        panes: presetPanes(preset),
      }))}
    />
  );
}
