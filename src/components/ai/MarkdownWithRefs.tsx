import { Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { RefChip } from "@/components/ai/RefChip";
import { ProposalCard } from "@/components/ai/ProposalCard";
import { shouldAutoApplyChatToDraft } from "@/lib/draftSession";
import { extractProposal, stripProposalBlock } from "@/lib/proposals";
import { useDashboardStore } from "@/state/useDashboardStore";
import { splitRefTags } from "@/lib/refs";
import { Markdown } from "@/components/ai/Markdown";

function renderTextWithRefs(text: string): ReactNode {
  const segments = splitRefTags(text);
  if (segments.length === 1 && segments[0].type === "text") {
    return text;
  }
  return segments.map((seg, i) => {
    if (seg.type === "text") {
      return seg.value ? <Fragment key={i}>{seg.value}</Fragment> : null;
    }
    return <RefChip key={i} target={seg.target} />;
  });
}

function processChildren(children: ReactNode): ReactNode {
  if (typeof children === "string") {
    return renderTextWithRefs(children);
  }
  if (Array.isArray(children)) {
    return children.map((child, i) => (
      <Fragment key={i}>{processChildren(child)}</Fragment>
    ));
  }
  if (isValidElement(children)) {
    const el = children as ReactElement<{ children?: ReactNode }>;
    const inner = el.props?.children;
    if (inner === undefined || inner === null) return el;
    return cloneElement(el, undefined, processChildren(inner));
  }
  return children;
}

interface MarkdownWithRefsProps {
  children: string;
}

export function MarkdownWithRefs({ children }: MarkdownWithRefsProps) {
  const phase = useDashboardStore((s) => s.phase);
  const composerDraftActive = useDashboardStore((s) => s.composerDraftActive);
  const iterateEditTarget = useDashboardStore((s) => s.iterateEditTarget);
  const proposal = extractProposal(children);
  const body = proposal ? stripProposalBlock(children) : children;
  const showProposalCard =
    proposal &&
    !shouldAutoApplyChatToDraft({
      composerDraftActive,
      phase,
      iterateEditTarget,
    });

  return (
    <>
      <Markdown
        components={{
          p: ({ children: c, ...rest }) => (
            <p {...rest} className="mb-2 last:mb-0">
              {processChildren(c)}
            </p>
          ),
          li: ({ children: c, ...rest }) => (
            <li {...rest} className="leading-snug">
              {processChildren(c)}
            </li>
          ),
          h1: ({ children: c, ...rest }) => (
            <h1
              {...rest}
              className="mt-3 mb-2 font-sans text-[19px] font-semibold leading-tight text-ink"
            >
              {processChildren(c)}
            </h1>
          ),
          h2: ({ children: c, ...rest }) => (
            <h2
              {...rest}
              className="mt-3 mb-1.5 font-sans text-[17px] font-semibold leading-tight text-ink"
            >
              {processChildren(c)}
            </h2>
          ),
          h3: ({ children: c, ...rest }) => (
            <h3
              {...rest}
              className="mt-3 mb-1 uppercase tracking-widest text-[11px] font-semibold text-ink"
            >
              {processChildren(c)}
            </h3>
          ),
          h4: ({ children: c, ...rest }) => (
            <h4
              {...rest}
              className="mt-2 mb-1 uppercase tracking-widest text-[10.5px] font-semibold text-ink-2"
            >
              {processChildren(c)}
            </h4>
          ),
          h5: ({ children: c, ...rest }) => (
            <h5
              {...rest}
              className="mt-2 mb-1 uppercase tracking-widest text-[10px] font-semibold text-ink-2"
            >
              {processChildren(c)}
            </h5>
          ),
          h6: ({ children: c, ...rest }) => (
            <h6
              {...rest}
              className="mt-2 mb-1 uppercase tracking-widest text-[10px] font-semibold text-ink-3"
            >
              {processChildren(c)}
            </h6>
          ),
          blockquote: ({ children: c, ...rest }) => (
            <blockquote
              {...rest}
              className="my-2 border-l-2 border-ink pl-3 font-sans italic text-ink-2"
            >
              {processChildren(c)}
            </blockquote>
          ),
          // Table cells and headers can carry [[s:cat]] / [[t:Txx]] tags too —
          // the model often outputs comparison tables of sections.
          td: ({ children: c, ...rest }) => (
            <td {...rest} className="border-b border-rule px-2 py-1 text-ink">
              {processChildren(c)}
            </td>
          ),
          th: ({ children: c, ...rest }) => (
            <th
              {...rest}
              className="border-b border-ink px-2 py-1 text-left font-mono text-[10.5px] uppercase tracking-wider text-ink-2"
            >
              {processChildren(c)}
            </th>
          ),
          // Inline marks: ref tags can appear inside **bold**, *italic*, or a
          // markdown link. processChildren already recurses into elements, but
          // only when the parent component itself calls it; since these are
          // sometimes the leaf wrapper (e.g. a standalone "**[[s:lab]]**"
          // markdown line) we have to opt them in explicitly.
          strong: ({ children: c, ...rest }) => (
            <strong {...rest} className="font-semibold text-ink">
              {processChildren(c)}
            </strong>
          ),
          em: ({ children: c, ...rest }) => (
            <em {...rest} className="font-sans italic text-ink">
              {processChildren(c)}
            </em>
          ),
          a: ({ children: c, href, ...rest }) => (
            <a
              {...rest}
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-accent underline underline-offset-2 hover:opacity-80"
            >
              {processChildren(c)}
            </a>
          ),
          code: ({
            inline,
            className,
            children: c,
            ...rest
          }: {
            inline?: boolean;
            className?: string;
            children?: ReactNode;
          }) => {
            if (
              !inline &&
              className === "language-carework-proposal" &&
              showProposalCard &&
              proposal
            ) {
              return <ProposalCard proposal={proposal} />;
            }
            if (inline) {
              // Inline `code` may wrap a [[s:cat]] / [[t:Txx]] tag — process
              // them so they still render as chips. Block code is left raw to
              // preserve verbatim snippets.
              return (
                <code
                  {...rest}
                  className="rounded-sm border border-rule bg-paper-2 px-1 py-px font-mono text-[12px] text-ink"
                >
                  {processChildren(c)}
                </code>
              );
            }
            return (
              <code
                {...rest}
                className="block whitespace-pre-wrap font-mono text-[12px] leading-snug text-ink"
              >
                {c}
              </code>
            );
          },
        }}
      >
        {body}
      </Markdown>
      {showProposalCard && proposal && !body.includes("```carework-proposal") ? (
        <ProposalCard proposal={proposal} />
      ) : null}
    </>
  );
}
