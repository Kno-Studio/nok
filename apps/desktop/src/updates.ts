import { z } from "zod";

const LATEST_RELEASE = "https://api.github.com/repos/Kno-Studio/nok/releases/latest";

const Release = z.object({
  tag_name: z.string().regex(/^v?\d+\.\d+\.\d+$/),
  assets: z.array(z.object({ name: z.string(), state: z.string() })),
});

const parts = (version: string) => version.replace(/^v/, "").split(".").map(Number);

export function isNewer(version: string, than: string): boolean {
  const [a, b] = [parts(version), parts(than)];
  const at = a.findIndex((n, i) => n !== b[i]);
  return at !== -1 && (a[at] ?? 0) > (b[at] ?? 0);
}

/** The version in GitHub's answer, when it's newer than this one and ready to download. */
export function readUpdate(answer: unknown, current: string): string | null {
  const { tag_name, assets } = Release.parse(answer);
  // A release is public before its file has finished uploading.
  const ready = assets.some((a) => a.name.endsWith(".dmg") && a.state === "uploaded");
  return ready && isNewer(tag_name, current) ? tag_name.replace(/^v/, "") : null;
}

/** Asks GitHub for a newer version. Null when this is the newest; rejects when it can't tell. */
export async function findUpdate(current: string): Promise<string | null> {
  const answer = await fetch(LATEST_RELEASE, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "Nok" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status}.`);
  return readUpdate(await answer.json(), current);
}
