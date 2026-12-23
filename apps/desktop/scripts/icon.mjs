// Redraws build/icon.png and build/icon.icns from build/icon.svg. macOS only; run it after
// changing the SVG and commit what it writes.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const build = join(dirname(fileURLToPath(import.meta.url)), "../build");
const png = join(build, "icon.png");
const tmp = mkdtempSync(join(tmpdir(), "nok-icon-"));
const set = join(tmp, "icon.iconset");
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: ["ignore", "ignore", "inherit"] });

try {
  run("sips", "-s", "format", "png", join(build, "icon.svg"), "--out", png);
  run("mkdir", set);
  for (const size of [16, 32, 128, 256, 512]) {
    run("sips", "-z", `${size}`, `${size}`, png, "--out", join(set, `icon_${size}x${size}.png`));
    const double = `${size * 2}`;
    run("sips", "-z", double, double, png, "--out", join(set, `icon_${size}x${size}@2x.png`));
  }
  run("iconutil", "-c", "icns", set, "-o", join(build, "icon.icns"));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
