// Redraws build/dmg.png and build/dmg@2x.png from build/dmg.html. Runs in Electron; commit
// what it writes.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow } from "electron";

const [width, height] = [660, 440];
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const font = createRequire(join(root, "../web/package.json")).resolve(
  "@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2",
);

app.commandLine.appendSwitch("force-color-profile", "srgb");

async function draw() {
  const win = new BrowserWindow({
    show: false,
    width,
    height,
    useContentSize: true,
    frame: false,
    webPreferences: { offscreen: { deviceScaleFactor: 2 } },
  });
  await win.loadFile(join(root, "build/dmg.html"));
  await win.webContents.executeJavaScript(`(async () => {
    const src = "url(data:font/woff2;base64,${readFileSync(font).toString("base64")})";
    document.fonts.add(await new FontFace("Inter Tight", src, { weight: "100 900" }).load());
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  })()`);
  const shot = await win.webContents.capturePage();
  const size = (scale) => ({ width: width * scale, height: height * scale, quality: "best" });
  writeFileSync(join(root, "build/dmg@2x.png"), shot.resize(size(2)).toPNG({ scaleFactor: 1 }));
  writeFileSync(join(root, "build/dmg.png"), shot.resize(size(1)).toPNG({ scaleFactor: 1 }));
  app.quit();
}

// Electron isn't ready until this file has run, so waiting for it up here would hang.
app
  .whenReady()
  .then(draw)
  .catch((err) => {
    console.error(err);
    app.exit(1);
  });
