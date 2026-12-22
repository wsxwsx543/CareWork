import clsx from "clsx";
import { useState } from "react";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { Icon } from "@/components/ui/Icon";
import { categoryMeta, sectionOrder } from "@/lib/categories";
import { useCurrentHomework, useDashboardStore } from "@/state/useDashboardStore";
import { useIsCardUi } from "@/lib/uiDensity";
import type { Proposal, TaskCategory } from "@/types";

interface ProposalCardProps {
  proposal: Proposal;
}

export function ProposalCard({ proposal }: ProposalCardProps) {
  const applyProposalToDraft = useDashboardStore((s) => s.applyProposalToDraft);
  const clearDraftSeeds = useDashboardStore((s) => s.clearDraftSeeds);
  const setPhase = useDashboardStore((s) => s.setPhase);
  const isCard = useIsCardUi();
  const current = useCurrentHomework();
  const nextVersion = (current?.version ?? 0) + 1;
  const [applied, setApplied] = useState(false);

  const handleApply = () => {
    applyProposalToDraft(proposal);
    setApplied(true);
  };

  const handleUndo = () => {
    clearDraftSeeds();
    setPhase(null);
    setApplied(false);
  };

  const kindLabel: Record<Proposal["kind"], string> = {
    create: "New homework",
    refine: "Refined homework",
    pivot: "Pivoted homework",
    revert: "Reverted homework",
  };

  const byCat = new Map<TaskCategory, Proposal["tasks"]>();
  for (const t of proposal.tasks) {
    const arr = byCat.get(t.category) ?? [];
    arr.push(t);
    byCat.set(t.category, arr);
  }

  let n = 0;

  return (
    <div className="my-3 rounded-xl border border-rule-strong bg-paper-2 p-4 shadow-[0_6px_16px_-10px_rgba(23,21,19,0.18)]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="smallcaps-ink">{kindLabel[proposal.kind]}</span>
        {proposal.kind !== "create" ? (
          <span className="font-mono text-[11px] text-ink-3">
            → Hw No. {String(nextVersion).padStart(3, "0")}
          </span>
        ) : null}
      </div>

      <h4 className="mt-2 font-serif text-[16px] font-medium text-ink">{proposal.title}</h4>
      <p className="mt-1 font-serif text-[13px] text-ink-2">{proposal.summary}</p>
      {proposal.clinicianNote ? (
        <p className="mt-2 border-l-2 border-ink pl-2 font-serif italic text-[13px] text-ink-2">
          {proposal.clinicianNote}
        </p>
      ) : null}
      {proposal.iterationNote ? (
        <p className="mt-1 marginalia">— {proposal.iterationNote}</p>
      ) : null}

      <div className="mt-4 space-y-3">
        {sectionOrder
          .filter((c) => (byCat.get(c)?.length ?? 0) > 0)
          .map((c) => {
            const tasks = byCat.get(c)!;
            return (
              <div key={c}>
                <div className="flex items-center gap-2">
                  <CategoryGlyph category={c} size={18} />
                  <span className="smallcaps">{categoryMeta(c).label}</span>
                </div>
                <ol className="mt-1 space-y-1 pl-1">
                  {tasks.map((t) => {
                    n += 1;
                    return (
                      <li
                        key={`${c}-${t.title}-${n}`}
                        className="flex gap-2 font-serif text-[13px] text-ink"
                      >
                        <span className="font-mono text-[11px] text-ink-3">
                          {String(n).padStart(2, "0")}.
                        </span>
                        <span>{t.title}</span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-rule pt-3">
        <button
          type="button"
          data-track-action="ai.proposal.apply"
          onClick={handleApply}
          disabled={applied}
          className={clsx("btn-accent", applied && "opacity-60")}
        >
          {isCard ? "Apply" : "Open in composer"}
        </button>
        <button
          type="button"
          data-track-action="ai.proposal.undo"
          onClick={handleUndo}
          disabled={!applied}
          className="btn-ghost inline-flex items-center gap-1"
          title="Undo this AI suggestion"
        >
          <Icon name="refresh" size={11} />
          Undo
        </button>
        <span className="font-serif italic text-[12px] text-ink-3">
          {applied
            ? "Applied — Undo restores the previous view."
            : isCard
              ? "Loads this plan into the homework view — review then Assign."
              : "Review and assign from the panel on the right."}
        </span>
      </div>
    </div>
  );
}
