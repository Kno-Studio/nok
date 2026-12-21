export type DiffLine = [sign: "+" | "-" | " ", line: string];

/** Past this many comparisons, the changed part is shown as removed, then added. */
const MAX_CELLS = 250_000;

/** What changed between two texts, line by line, so a kept line isn't counted as an edit. */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before === "" ? [] : before.split("\n");
  const b = after === "" ? [] : after.split("\n");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (
    end < a.length - start &&
    end < b.length - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  ) {
    end++;
  }
  const kept = (line: string): DiffLine => [" ", line];
  return [
    ...a.slice(0, start).map(kept),
    ...changed(a.slice(start, a.length - end), b.slice(start, b.length - end)),
    ...a.slice(a.length - end).map(kept),
  ];
}

function changed(a: string[], b: string[]): DiffLine[] {
  if (a.length * b.length > MAX_CELLS) {
    return [...a.map((l): DiffLine => ["-", l]), ...b.map((l): DiffLine => ["+", l])];
  }
  // common[i][j] is the longest common run of lines in a[i…] and b[j…].
  const common = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  const at = (i: number, j: number) => common[i]?.[j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--) {
    const row = common[i] as Uint32Array;
    for (let j = b.length - 1; j >= 0; j--) {
      row[j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push([" ", a[i] as string]);
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && at(i + 1, j) >= at(i, j + 1))) {
      out.push(["-", a[i++] as string]);
    } else {
      out.push(["+", b[j++] as string]);
    }
  }
  return out;
}

export interface LineCount {
  additions: number;
  deletions: number;
}

export const countLines = (lines: DiffLine[]): LineCount => ({
  additions: lines.filter(([sign]) => sign === "+").length,
  deletions: lines.filter(([sign]) => sign === "-").length,
});
