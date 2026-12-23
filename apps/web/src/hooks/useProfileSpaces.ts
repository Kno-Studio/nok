import { activeProfileId, spacesOf } from "@nok/client-runtime";
import type { Space } from "@nok/contracts";
import { useMemo } from "react";
import { useNok } from "@/state/session";

/** The active profile's spaces; null until spaces load. Memoised, so it's safe as a dep. */
export function useProfileSpaces(): Space[] | null {
  const spaces = useNok((s) => s.spaces);
  const profileId = useNok(activeProfileId);
  return useMemo(() => (spaces === null ? null : spacesOf(spaces, profileId)), [spaces, profileId]);
}
