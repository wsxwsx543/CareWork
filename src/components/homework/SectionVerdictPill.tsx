import clsx from "clsx";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { SectionStatus } from "@/lib/evaluationBrief";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { Homework, TaskCategory } from "@/types";

interface SectionVerdictPillProps {
  homework: Homework;
  category: TaskCategory;
  draft?: string;
  status?: SectionStatus;
  confidenceNote?: string;
}

const statusStyle: Record<SectionStatus, string> = {
  strong: "border-accent/40 bg-accent/15",
  mixed: "border-rule-strong bg-paper-2/60",
  concern: "border-[#c08b78]/55 bg-[#f7e6dc]",
};

const statusLabel: Record<SectionStatus, string> = {
  strong: "Strong",
  mixed: "Mixed",
  concern: "Concern",
};

/**
 * Renders the AI's section verdict pill at the top of a section disclosure
 * body. When phase=evaluate this is the second source of structure (after
 * the right-rail brief) — clinician can accept, edit, or override the
 * suggested status without leaving the article.
 */
export function SectionVerdictPill({
  homework,
  category,
  draft,
  status,
  confidenceNote,
}: SectionVerdictPillProps) {
  const phase = useDashboardStore((s) => s.phase);
  const acceptVerdict = useDashboardStore((s) => s.acceptSectionVerdict);
  const clearVerdict = useDashboardStore((s) => s.clearAcceptedSectionVerdict);

  // The accepted verdict now lives on the Homework itself, so it survives
  // into Iterate, into archived packets, and (eventually) page refreshes.
  const persisted = homework.sectionVerdicts?.[category];
  const acceptedText = persisted?.text;
  const persistedStatus = persisted?.status;

  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState("");

  useEffect(() => {
    if (!editing) {
      setEditValue(acceptedText ?? draft ?? "");
    }
  }, [acceptedText, draft, editing]);

  const hasDraft = !!(draft && draft.trim());
  const hasAccepted = !!(acceptedText && acceptedText.trim());
  if (!hasDraft && !hasAccepted) return null;

  const displayed = acceptedText ?? draft ?? "";
  const isAccepted = hasAccepted;
  const isAiDraft = !isAccepted;
  const effectiveStatus = persistedStatus ?? status;
  const readOnly = phase === "iterate";
  const iterateBriefSnapshot = readOnly && !isAccepted && hasDraft;

  return (
    <div
      className={clsx(
        "mx-3 mt-2 rounded-md border px-3 py-2",
        effectiveStatus ? statusStyle[effectiveStatus] : "border-rule bg-paper-2/40",
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-ink-2">
          <Icon name="ai" size={11} className="text-[#8a3b2b]" />
          Section verdict
          {effectiveStatus ? (
            <span className="rounded-full bg-paper/70 px-1.5 py-px text-ink-2">
              {statusLabel[effectiveStatus]}
            </span>
          ) : null}
          {readOnly && isAccepted ? (
            <span className="rounded-full bg-paper/70 px-1.5 py-px font-sans italic normal-case tracking-normal text-accent">
              accepted in evaluation
            </span>
          ) : iterateBriefSnapshot ? (
            <span className="rounded-full bg-paper/70 px-1.5 py-px font-sans italic tracking-normal text-ink-3">
              From evaluation brief
            </span>
          ) : isAiDraft ? (
            <span className="rounded-full bg-paper/70 px-1.5 py-px font-sans italic normal-case tracking-normal text-ink-3">
              draft
            </span>
          ) : (
            <span className="rounded-full bg-paper/70 px-1.5 py-px font-sans italic normal-case tracking-normal text-accent">
              accepted
            </span>
          )}
        </span>
        {!editing && !readOnly ? (
          <div className="flex shrink-0 items-center gap-1">
            {isAiDraft ? (
              <button
                type="button"
                data-track-action="eval.verdict.accept"
                onClick={() => acceptVerdict(homework.id, category, displayed)}
                className="btn-ghost text-[11px]"
                title="Accept this verdict"
              >
                Accept
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setEditValue(displayed);
                setEditing(true);
              }}
              className="btn-ghost text-[11px]"
              title="Edit the verdict"
            >
              <Icon name="edit" size={10} className="mr-1" /> Edit
            </button>
            {isAccepted ? (
              <button
                type="button"
                onClick={() => clearVerdict(homework.id, category)}
                className="btn-ghost text-[11px]"
                title="Discard the accepted verdict"
              >
                Discard
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            rows={2}
            className="w-full resize-none rounded-sm border border-rule bg-paper px-2 py-1 font-sans text-[13px] leading-snug text-ink outline-none focus:border-ink"
          />
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="btn-ghost text-[11px]"
            >
              Cancel
            </button>
            <button
              type="button"
              data-track-action="eval.verdict.save"
              onClick={() => {
                acceptVerdict(homework.id, category, editValue);
                setEditing(false);
              }}
              className="btn-accent text-[11px]"
            >
              Save
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-1 font-sans text-[13px] leading-snug text-ink">
          {displayed}
        </p>
      )}

      {!editing && confidenceNote ? (
        <p className="mt-1 font-sans italic text-[11.5px] text-ink-3">
          {confidenceNote}
        </p>
      ) : null}
    </div>
  );
}
