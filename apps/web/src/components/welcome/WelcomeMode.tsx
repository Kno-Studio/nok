import { ACCESS_MODES, type AccessMode, PERMISSION_NAMES } from "@nok/contracts";
import { ChoiceList } from "@nok/ui/components/choice-list";
import { PERMISSION_HINTS } from "@/components/thread/PermissionItems";
import { getSession, useNok } from "@/state/session";

/** How much new threads may do without asking. */
export function WelcomeMode() {
  const mode = useNok((s) => s.defaultPermission);
  return (
    <ChoiceList
      label="New threads start in"
      options={ACCESS_MODES.map((id) => ({
        id,
        label: PERMISSION_NAMES[id],
        hint:
          id === "full_access"
            ? `${PERMISSION_HINTS[id]} Only in folders you trust.`
            : PERMISSION_HINTS[id],
      }))}
      value={[mode]}
      onChange={([id]) => getSession().setDefaultPermission(id as AccessMode)}
    />
  );
}
