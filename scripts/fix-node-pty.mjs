// pnpm can unpack node-pty's macOS spawn-helper without its execute bit, and then every
// terminal fails with "posix_spawnp failed". Restore it after each install.
import { chmodSync, existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

if (process.platform === "darwin") {
  let root;
  try {
    const require = createRequire(join(process.cwd(), "apps/daemon/package.json"));
    root = dirname(require.resolve("node-pty/package.json"));
  } catch {
    process.exit(0);
  }
  const dirs = [
    join(root, "build/Release"),
    ...["arm64", "x64"].map((a) => join(root, `prebuilds/darwin-${a}`)),
  ];
  for (const dir of dirs) {
    const helper = join(dir, "spawn-helper");
    if (existsSync(dir) && readdirSync(dir).includes("spawn-helper")) chmodSync(helper, 0o755);
  }
}
