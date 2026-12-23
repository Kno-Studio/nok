import headless from "@xterm/headless";

export interface ScreenSource {
  data: string;
  cols: number;
  rows: number;
  /** A job's output comes from a pipe, with bare newlines. */
  piped: boolean;
}

/** The last `lines` lines a terminal shows, as plain text: redraws and colours are played out. */
export async function readScreen(source: ScreenSource, lines: number): Promise<string> {
  const { data, cols, rows, piped } = source;
  const term = new headless.Terminal({
    cols,
    rows,
    scrollback: 5000,
    convertEol: piped,
    allowProposedApi: true,
  });
  try {
    await new Promise<void>((done) => term.write(data, done));
    const { active } = term.buffer;
    const shown: string[] = [];
    for (let i = 0; i < active.length; i++) {
      const line = active.getLine(i);
      const text = line?.translateToString(true) ?? "";
      if (line?.isWrapped && shown.length > 0) shown[shown.length - 1] += text;
      else shown.push(text);
    }
    return shown.join("\n").replace(/^\n+/, "").trimEnd().split("\n").slice(-lines).join("\n");
  } finally {
    term.dispose();
  }
}
