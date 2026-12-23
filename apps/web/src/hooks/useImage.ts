import { useEffect, useState } from "react";
import { getSession } from "@/state/session";

const cache = new Map<string, Promise<string>>();

/** Shows a just-sent image from memory instead of asking the daemon for it again. */
export const rememberImage = (id: string, url: string) => cache.set(id, Promise.resolve(url));

export function loadImage(id: string): Promise<string> {
  let url = cache.get(id);
  if (!url) {
    url = getSession()
      .request("attachment.read", { id })
      .then((r) => `data:${r.mime};base64,${r.base64}`);
    cache.set(id, url);
    url.catch(() => cache.delete(id));
  }
  return url;
}

/** A stored image as something an <img> can show. */
export function useImage(id: string): { src: string | null; missing: boolean } {
  const [state, setState] = useState<{ src: string | null; missing: boolean }>({
    src: null,
    missing: false,
  });
  useEffect(() => {
    let live = true;
    loadImage(id).then(
      (src) => live && setState({ src, missing: false }),
      () => live && setState({ src: null, missing: true }),
    );
    return () => {
      live = false;
    };
  }, [id]);
  return state;
}
