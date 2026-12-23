/** Keeps the last `max` characters of a stream, in chunks so appends stay cheap. */
export function createRing(max: number) {
  const chunks: string[] = [];
  let size = 0;
  return {
    push(data: string) {
      chunks.push(data);
      size += data.length;
      while (size > max) {
        const first = chunks[0] as string;
        const excess = size - max;
        if (first.length <= excess) {
          chunks.shift();
          size -= first.length;
        } else {
          chunks[0] = first.slice(excess);
          size = max;
        }
      }
    },
    text: () => chunks.join(""),
  };
}
