export const REPO = "https://github.com/Kno-Studio/nok";
export const RELEASES = `${REPO}/releases`;

export const dmgUrl = (version: string) =>
  `${RELEASES}/download/v${version}/Nok-${version}-arm64.dmg`;
