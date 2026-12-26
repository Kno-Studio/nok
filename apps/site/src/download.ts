import { LATEST_RELEASE, RELEASES } from "./config.ts";
import { releases } from "./releases.ts";

export interface Download {
  version: string;
  url: string;
  /** Unknown when GitHub can't be reached. */
  megabytes?: number;
}

/** The Mac download in GitHub's answer about a release. */
export function readRelease(release: unknown): Download | undefined {
  const { tag_name, assets } = (release ?? {}) as {
    tag_name?: string;
    assets?: { name: string; size: number; browser_download_url: string }[];
  };
  const dmg = assets?.find(({ name }) => name.endsWith(".dmg"));
  if (!tag_name || !dmg) return undefined;
  return {
    version: tag_name.replace(/^v/, ""),
    url: dmg.browser_download_url,
    megabytes: Math.round(dmg.size / 1_000_000),
  };
}

async function ask(): Promise<Download> {
  // Only a private repo needs a token.
  const token = process.env.GITHUB_TOKEN;
  try {
    const answer = await fetch(LATEST_RELEASE, {
      headers: { "User-Agent": "nok-site", ...(token && { Authorization: `Bearer ${token}` }) },
      signal: AbortSignal.timeout(8000),
    });
    const download = answer.ok ? readRelease(await answer.json()) : undefined;
    if (download) return download;
    console.warn(`GitHub gave no release (${answer.status}). Using the changelog's version.`);
  } catch {
    console.warn("GitHub can't be reached. Using the changelog's version.");
  }
  const [{ data }] = await releases();
  return {
    version: data.version,
    url: `${RELEASES}/download/v${data.version}/Nok-${data.version}-arm64.dmg`,
  };
}

let asked: Promise<Download> | undefined;

/** The newest version people can download, asked once per build. */
export function latestDownload(): Promise<Download> {
  asked ??= ask();
  return asked;
}
