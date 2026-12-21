/** A path with its folders quiet and the file name standing out. */
export function PathName({ path }: { path: string }) {
  const slash = path.lastIndexOf("/") + 1;
  return (
    <>
      <span className="text-fg-3">{path.slice(0, slash)}</span>
      <span className="text-fg">{path.slice(slash)}</span>
    </>
  );
}
