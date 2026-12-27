import { DOWNLOAD_PAGE } from "@nok/contracts";
import { Button } from "@nok/ui/components/button";
import { NoticeRow } from "@nok/ui/components/notice-row";
import { useEffect } from "react";
import { openInBrowser } from "@/lib/open-link";
import { updateLater, useUpdate, watchUpdates } from "@/state/update";

/** Says a newer Nok is out. Gone when there isn't one. */
export function UpdateNotice() {
  const version = useUpdate();
  useEffect(watchUpdates, []);
  if (!version) return null;
  return (
    <div className="shrink-0 px-2 pt-2">
      <NoticeRow
        actions={
          <>
            <Button onClick={() => openInBrowser(DOWNLOAD_PAGE)}>Download</Button>
            <Button variant="quiet" onClick={updateLater}>
              Later
            </Button>
          </>
        }
      >
        Nok {version} is out
      </NoticeRow>
    </div>
  );
}
