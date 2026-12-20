import { writeFileSync } from "node:fs";
import { renderThemeCss, renderTokensCss } from "../src/css.ts";

const out = (name: string) => new URL(`../css/${name}`, import.meta.url);
writeFileSync(out("tokens.css"), renderTokensCss());
writeFileSync(out("theme.css"), renderThemeCss());
