import { CodeBlock } from "@nok/ui/components/code-block";
import { isValidElement, type ReactNode } from "react";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CodeActions, InlineCode, TableCell } from "./CodeActions";

function readBlock(children: ReactNode): { code: string; language: string | null } {
  if (!isValidElement<{ className?: string; children?: unknown }>(children)) {
    return { code: "", language: null };
  }
  const { className, children: code } = children.props;
  return {
    code: String(code ?? "").replace(/\n$/, ""),
    language: className?.match(/language-(\S+)/)?.[1] ?? null,
  };
}

/**
 * Agent replies as Markdown. Raw HTML is never rendered (react-markdown escapes it) and
 * unsafe link protocols are stripped by its default URL transform.
 */
const components: Components = {
  p: ({ children }) => <p className="whitespace-pre-wrap">{children}</p>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="underline decoration-fg-4 underline-offset-2 hover:decoration-ink"
    >
      {children}
    </a>
  ),
  ul: ({ children }) => <ul className="flex list-disc flex-col gap-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="flex list-decimal flex-col gap-1 pl-5">{children}</ol>,
  li: ({ children }) => <li className="marker:text-fg-3">{children}</li>,
  h1: ({ children }) => <h3 className="text-base font-semibold">{children}</h3>,
  h2: ({ children }) => <h3 className="text-base font-semibold">{children}</h3>,
  h3: ({ children }) => <h4 className="text-base font-semibold">{children}</h4>,
  h4: ({ children }) => <h4 className="text-base font-semibold">{children}</h4>,
  strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  blockquote: ({ children }) => (
    <blockquote className="flex flex-col gap-2 rounded-row bg-block px-3 py-2 text-fg-2">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="border-line" />,
  // Inline code by default; inside <pre> the block styles below take over.
  code: ({ children }) => <InlineCode>{children}</InlineCode>,
  pre: ({ children }) => (
    <CodeBlock actions={<CodeActions {...readBlock(children)} />}>{children}</CodeBlock>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-line-strong px-2 py-1 text-left font-semibold">{children}</th>
  ),
  td: ({ children }) => <TableCell>{children}</TableCell>,
};

export function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {text}
    </ReactMarkdown>
  );
}
