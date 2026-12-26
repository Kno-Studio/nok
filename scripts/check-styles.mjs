// Fails on styling that bypasses Nok's tokens: hard-coded colours, raw lengths and
// off-grid spacing in Tailwind classes. Layout math such as w-[min(560px,90vw)] is allowed.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOTS = ["apps/web/src", "apps/site/src", "packages/ui/src"];
const SPACING =
  /^-?(?:p[xytblr]?|m[xytblr]?|gap(?:-[xy])?|space-[xy]|w|h|min-[wh]|max-[wh]|size|top|left|right|bottom|inset(?:-[xy])?|translate-[xy]|scroll-m[tb]?)-(\d+)\.(\d+)$/;
const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab)\(/i;
const LENGTH = /^-?\d+(?:\.\d+)?(?:px|rem|em)$/;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(?:tsx?|astro)$/.test(name) && !/\.test\.tsx?$/.test(name)) yield path;
  }
}

/** The utility part of a class: everything after the last variant colon outside brackets. */
function utility(token) {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === "[" || ch === "(") depth++;
    else if (ch === "]" || ch === ")") depth--;
    else if (ch === ":" && depth === 0) start = i + 1;
  }
  return token.slice(start).replace(/^!|!$/g, "");
}

export function problem(token) {
  const u = utility(token);
  const spacing = SPACING.exec(u);
  if (spacing) {
    const [, whole, frac] = spacing;
    if (frac !== "5" || Number(whole) > 3) return "off the 4px grid";
  }
  const arbitrary = /-\[(.+)\]$/.exec(u);
  if (arbitrary) {
    const value = arbitrary[1];
    if (COLOR.test(value)) return "hard-coded colour";
    if (LENGTH.test(value)) return "raw length";
  }
  if (/^(?:bg|text|border|fill|stroke|ring|outline|decoration)-(?:white|black)$/.test(u)) {
    return "colour outside the palette";
  }
  return null;
}

const found = [];
for (const root of ROOTS) {
  for (const file of files(root)) {
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      for (const literal of line.matchAll(/"([^"\n]*)"|`([^`\n]*)`/g)) {
        for (const token of (literal[1] ?? literal[2] ?? "").split(/\s+/)) {
          const why = token && problem(token);
          if (why) found.push(`${relative(".", file)}:${i + 1}  ${token}  (${why})`);
        }
      }
    });
  }
}

if (found.length > 0) {
  console.error(`Styles that bypass Nok tokens (add a token or a @nok/ui component):\n`);
  for (const line of found) console.error(`  ${line}`);
  process.exit(1);
}
