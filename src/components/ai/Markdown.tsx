import clsx from "clsx";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownProps {
  children: string;
  components?: Components;
  /** Tighter typography for inline AI summary popovers. */
  compact?: boolean;
}

const baseComponents: Components = {
  h1: ({ children, ...rest }) => (
    <h1
      {...rest}
      className="mt-3 mb-2 font-serif text-[19px] font-semibold leading-tight text-ink"
    >
      {children}
    </h1>
  ),
  h2: ({ children, ...rest }) => (
    <h2
      {...rest}
      className="mt-3 mb-1.5 font-serif text-[17px] font-semibold leading-tight text-ink"
    >
      {children}
    </h2>
  ),
  h3: ({ children, ...rest }) => (
    <h3
      {...rest}
      className="mt-3 mb-1 uppercase tracking-widest text-[11px] font-semibold text-ink"
    >
      {children}
    </h3>
  ),
  h4: ({ children, ...rest }) => (
    <h4
      {...rest}
      className="mt-2 mb-1 uppercase tracking-widest text-[10.5px] font-semibold text-ink-2"
    >
      {children}
    </h4>
  ),
  p: ({ children, ...rest }) => (
    <p {...rest} className="mb-2 last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children, ...rest }) => (
    <ul
      {...rest}
      className="mb-2 list-disc pl-5 space-y-1 marker:text-ink-3"
    >
      {children}
    </ul>
  ),
  ol: ({ children, ...rest }) => (
    <ol
      {...rest}
      className="mb-2 list-decimal pl-5 space-y-1 marker:text-ink-3 marker:font-mono"
    >
      {children}
    </ol>
  ),
  li: ({ children, ...rest }) => (
    <li {...rest} className="leading-snug">
      {children}
    </li>
  ),
  strong: ({ children, ...rest }) => (
    <strong {...rest} className="font-semibold text-ink">
      {children}
    </strong>
  ),
  em: ({ children, ...rest }) => (
    <em {...rest} className="font-serif italic text-ink">
      {children}
    </em>
  ),
  a: ({ children, href, ...rest }) => (
    <a
      {...rest}
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-accent underline underline-offset-2 hover:opacity-80"
    >
      {children}
    </a>
  ),
  blockquote: ({ children, ...rest }) => (
    <blockquote
      {...rest}
      className="my-2 border-l-2 border-ink pl-3 font-serif italic text-ink-2"
    >
      {children}
    </blockquote>
  ),
  hr: (props) => (
    <hr {...props} className="my-3 border-0 border-t border-rule" />
  ),
  code: ({ inline, children, ...rest }: { inline?: boolean; children?: React.ReactNode }) => {
    if (inline) {
      return (
        <code
          {...rest}
          className="rounded-sm border border-rule bg-paper-2 px-1 py-px font-mono text-[12px] text-ink"
        >
          {children}
        </code>
      );
    }
    return (
      <code
        {...rest}
        className="block whitespace-pre-wrap font-mono text-[12px] leading-snug text-ink"
      >
        {children}
      </code>
    );
  },
  pre: ({ children, ...rest }) => (
    <pre
      {...rest}
      className="my-2 overflow-x-auto border border-rule bg-paper-2 p-2"
    >
      {children}
    </pre>
  ),
  table: ({ children, ...rest }) => (
    <div className="my-2 overflow-x-auto">
      <table
        {...rest}
        className="w-full border-collapse text-[12.5px]"
      >
        {children}
      </table>
    </div>
  ),
  th: ({ children, ...rest }) => (
    <th
      {...rest}
      className="border-b border-ink px-2 py-1 text-left font-mono text-[10.5px] uppercase tracking-wider text-ink-2"
    >
      {children}
    </th>
  ),
  td: ({ children, ...rest }) => (
    <td {...rest} className="border-b border-rule px-2 py-1 text-ink">
      {children}
    </td>
  ),
};

const compactOverrides: Components = {
  h1: ({ children, ...rest }) => (
    <h1
      {...rest}
      className="mt-2 mb-1 font-serif text-[15px] font-semibold leading-tight text-ink"
    >
      {children}
    </h1>
  ),
  h2: ({ children, ...rest }) => (
    <h2
      {...rest}
      className="mt-2 mb-1 font-serif text-[14px] font-semibold leading-tight text-ink"
    >
      {children}
    </h2>
  ),
  h3: ({ children, ...rest }) => (
    <h3
      {...rest}
      className="mt-1.5 mb-0.5 uppercase tracking-widest text-[10.5px] font-semibold text-ink"
    >
      {children}
    </h3>
  ),
  p: ({ children, ...rest }) => (
    <p {...rest} className="mb-1.5 last:mb-0 font-serif text-[13px] leading-snug text-ink-2">
      {children}
    </p>
  ),
  ul: ({ children, ...rest }) => (
    <ul
      {...rest}
      className="mb-1.5 list-disc pl-4 space-y-0.5 marker:text-ink-3"
    >
      {children}
    </ul>
  ),
  ol: ({ children, ...rest }) => (
    <ol
      {...rest}
      className="mb-1.5 list-decimal pl-4 space-y-0.5 marker:text-ink-3 marker:font-mono"
    >
      {children}
    </ol>
  ),
  li: ({ children, ...rest }) => (
    <li {...rest} className="font-serif text-[13px] leading-snug text-ink-2">
      {children}
    </li>
  ),
  blockquote: ({ children, ...rest }) => (
    <blockquote
      {...rest}
      className="my-1.5 border-l-2 border-ink pl-2 font-serif text-[13px] italic leading-snug text-ink-2"
    >
      {children}
    </blockquote>
  ),
};

/**
 * Field-notebook markdown renderer. No color other than ink-blue on links.
 */
export function Markdown({ children, components, compact }: MarkdownProps) {
  return (
    <div
      className={clsx(
        "markdown leading-relaxed text-ink",
        compact ? "text-[13px]" : "text-[13.5px]",
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          ...baseComponents,
          ...(compact ? compactOverrides : null),
          ...components,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
