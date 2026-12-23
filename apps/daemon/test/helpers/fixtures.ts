import { readFileSync } from "node:fs";

export function claudeFixture(name: string): string {
  return readFileSync(new URL(`../fixtures/claude/${name}`, import.meta.url), "utf8");
}

export async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of iterable) out.push(item);
  return out;
}

export function codexFixture(name: string): string {
  return readFileSync(new URL(`../fixtures/codex/${name}`, import.meta.url), "utf8");
}

export function antigravityFixture(name: string): string {
  return readFileSync(new URL(`../fixtures/antigravity/${name}`, import.meta.url), "utf8");
}

export function grokFixture(name: string): string {
  return readFileSync(new URL(`../fixtures/grok/${name}`, import.meta.url), "utf8");
}
