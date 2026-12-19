/**
 * Splits a byte stream into lines. Chunks can end mid-line (or mid-character),
 * so the tail is held until the next chunk or `flush()`.
 */
export function createLineSplitter(onLine: (line: string) => void) {
  const decoder = new TextDecoder();
  let buffer = "";

  const emit = (line: string) => {
    const trimmed = line.trim();
    if (trimmed.length > 0) onLine(trimmed);
  };

  return {
    push(chunk: Uint8Array | string) {
      buffer += typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        emit(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
    },
    flush() {
      buffer += decoder.decode();
      emit(buffer);
      buffer = "";
    },
  };
}
