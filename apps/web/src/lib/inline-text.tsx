import { Fragment } from "react";

/**
 * Plain-text rendering for agent replies until Markdown lands: paragraphs split on blank
 * lines, `backticks` become code chips. No HTML is ever interpreted.
 */
export function InlineText({ text }: { text: string }) {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <>
      {paragraphs.map((para, p) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs have no identity beyond order.
        <p key={p} className="whitespace-pre-wrap">
          {para.split(/(`[^`\n]+`)/).map((part, i) =>
            part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: inline parts are positional.
              <code key={i} className="rounded-sm bg-code-bg px-1 py-px font-mono text-note">
                {part.slice(1, -1)}
              </code>
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: inline parts are positional.
              <Fragment key={i}>{part}</Fragment>
            ),
          )}
        </p>
      ))}
    </>
  );
}
