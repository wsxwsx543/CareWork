import clsx from "clsx";
import { useEffect, useMemo } from "react";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { Icon } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { EvaluationBriefCard } from "@/components/homework/EvaluationBriefCard";
import { SyntheticReviewProgress } from "@/components/homework/SyntheticReviewProgress";
import { VisitHandoffCard } from "@/components/homework/VisitHandoffCard";
import { categoryMeta, sectionOrder } from "@/lib/categories";
import { taskRefId } from "@/lib/refs";
import { DensitySection } from "@/components/ui/DensitySection";
import { useIsCardUi, useIsConciseUi } from "@/lib/uiDensity";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";
import type { Homework, TaskCategory } from "@/types";

export function EvaluationChecklist() {
  const isConcise = useIsConciseUi();
  const homework = useFocusedHomework();
  const focus = useDashboardStore((s) => s.evaluateFocusCategory);
  const setFocus = useDashboardStore((s) => s.setEvaluateFocusCategory);
  const setHighlightedRef = useDashboardStore((s) => s.setHighlightedRef);
  const openSectionAndScroll = useDashboardStore((s) => s.openSectionAndScroll);
  const grouped = useMemo(() => {
    const map = new Map<TaskCategory, ReturnType<typeof Array.prototype.map>>();
    if (!homework) return map;
    for (const cat of sectionOrder) {
      const tasks = homework.tasks.filter((t) => t.category === cat);
      if (tasks.length > 0) map.set(cat, tasks as never);
    }
    return map;
  }, [homework]);

  if (!homework) {
    return (
      <Instruction>— select a homework to evaluate.</Instruction>
    );
  }

  const categoriesInUse = Array.from(grouped.keys());
  const focusedCats = focus ? [focus] : categoriesInUse;

  const total = homework.tasks.length;
  const captured = homework.tasks.filter(
    (t) => (t.outcome ?? "").trim().length > 0,
  ).length;
  const allCaptured = total > 0 && captured === total;

  const focusIndex = focus ? categoriesInUse.indexOf(focus) : -1;
  const prevCat = focusIndex > 0 ? categoriesInUse[focusIndex - 1] : null;
  const nextCat =
    focusIndex >= 0 && focusIndex < categoriesInUse.length - 1
      ? categoriesInUse[focusIndex + 1]
      : null;

  return (
    <div className={isConcise ? "space-y-2" : "space-y-4"}>
      <SyntheticReviewProgress homeworkId={homework.id} />
      <EvaluationBriefCard />

      <DensitySection title="Outcomes to capture" defaultOpen>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="smallcaps">Outcomes captured</span>
          <span className="font-mono text-[11px] tabular-nums text-ink-3">
            {captured}/{total}
          </span>
        </div>
        <Instruction className="mt-1">
          Accept the drafts inline, edit, or skip — outcomes save to the homework.
        </Instruction>
      </div>

      <div className="flex items-center justify-between border-y border-rule py-2">
        <div className="font-mono text-[10.5px] uppercase tracking-widest text-ink-3">
          {focus ? `Focus · ${categoryMeta(focus).label}` : "All sections"}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => prevCat && setFocus(prevCat)}
            disabled={!prevCat}
            className="rounded-md p-1 text-ink-3 hover:text-ink disabled:opacity-30"
            title="Previous section"
          >
            <Icon name="chevron-left" size={14} />
          </button>
          <button
            type="button"
            onClick={() => setFocus(focus ? null : categoriesInUse[0] ?? null)}
            className="btn-ghost text-[11px]"
          >
            {focus ? "Show all" : "Focus mode"}
          </button>
          <button
            type="button"
            onClick={() => nextCat && setFocus(nextCat)}
            disabled={!nextCat}
            className="rounded-md p-1 text-ink-3 hover:text-ink disabled:opacity-30"
            title="Next section"
          >
            <Icon name="chevron-right" size={14} />
          </button>
        </div>
      </div>

      <ul className="space-y-4">
        {focusedCats.map((cat) => {
          const tasks = homework.tasks.filter((t) => t.category === cat);
          if (tasks.length === 0) return null;
          return (
            <li key={cat}>
              <div className="flex items-center gap-2">
                <CategoryGlyph category={cat} size={16} />
                <span className="smallcaps-ink">{categoryMeta(cat).label}</span>
              </div>
              <ol className="mt-1.5 space-y-1">
                {tasks.map((t) => {
                  const statusSet = t.status !== "pending";
                  const outcomeCaptured = (t.outcome ?? "").trim().length > 0;
                  const ref = taskRefId(homework, t);
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        onMouseEnter={() =>
                          setHighlightedRef({ kind: "task", id: ref })
                        }
                        onMouseLeave={() => setHighlightedRef(null)}
                        onClick={() => {
                          openSectionAndScroll(homework.id, cat, ref);
                        }}
                        className="flex w-full items-center gap-2 border-b border-rule py-1.5 text-left transition hover:bg-paper-2/40"
                      >
                        <Tick filled={statusSet} />
                        <Tick filled={outcomeCaptured} />
                        <span className="min-w-0 flex-1 truncate font-serif text-[13px] text-ink">
                          {t.title}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] uppercase tracking-widest text-ink-3">
                          {ref}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </li>
          );
        })}
      </ul>
      </DensitySection>

      <DensitySection title="Outcome audit" defaultOpen={false}>
        <OutcomeAuditPanel
          homework={homework}
          captured={captured}
          total={total}
        />
      </DensitySection>

      {allCaptured ? (
        <DensitySection title="Visit handoff" defaultOpen={false}>
          <VisitHandoffCard homework={homework} />
        </DensitySection>
      ) : null}
    </div>
  );
}

/** Dock action for moving from Evaluate → Iterate (used in PhaseFlowDock). */
export function usePlanNextFlowAction() {
  const homework = useFocusedHomework();
  const finishMove = useDashboardStore((s) => s.finishEvaluateMoveToIterate);
  const requestSuggestion = useDashboardStore((s) => s.requestIterationSuggestion);

  if (!homework) return null;

  const total = homework.tasks.length;
  const captured = homework.tasks.filter(
    (t) => (t.outcome ?? "").trim().length > 0,
  ).length;
  const canPlanNext = total === 0 || captured >= Math.ceil(total / 2);

  const onClick = () => {
    if (!canPlanNext) return;
    finishMove(homework.id);
    void requestSuggestion(homework.id);
  };

  const hint = canPlanNext
    ? "Verdicts and outcomes will be saved to this homework."
    : `Capture at least ${Math.ceil(total / 2) - captured} more outcome${
        Math.ceil(total / 2) - captured === 1 ? "" : "s"
      } to move on.`;

  return { canPlanNext, onClick, hint };
}

/** Docked at the bottom of the composer rail during Evaluate (not in scroll). */
export function EvaluationPlanNextFooter() {
  const planNext = usePlanNextFlowAction();
  if (!planNext) return null;

  return (
    <section className="shrink-0 border-t-2 border-ink bg-paper px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="smallcaps">Plan next</div>
          <p className="mt-0.5 font-serif italic text-[12px] text-ink-3">
            {planNext.hint}
          </p>
        </div>
        <button
          type="button"
          onClick={planNext.onClick}
          disabled={!planNext.canPlanNext}
          className="btn-accent"
          title="Persist verdicts + summary and move to Iterate"
        >
          Plan next iteration
          <Icon name="chevron-right" size={12} className="ml-1" />
        </button>
      </div>
    </section>
  );
}

function OutcomeAuditPanel({
  homework,
  captured,
  total,
}: {
  homework: Homework;
  captured: number;
  total: number;
}) {
  const auditSlot = useDashboardStore((s) => s.evaluationAudits[homework.id]);
  const dismissed = useDashboardStore(
    (s) => s.dismissedAuditFlags[homework.id] ?? {},
  );
  const requestAudit = useDashboardStore((s) => s.requestOutcomeAudit);
  const dismissFlag = useDashboardStore((s) => s.dismissAuditFlag);
  const openSectionAndScroll = useDashboardStore((s) => s.openSectionAndScroll);
  const setEvaluateReviewTaskId = useDashboardStore(
    (s) => s.setEvaluateReviewTaskId,
  );
  const isCard = useIsCardUi();

  const ratio = total === 0 ? 0 : captured / total;
  const shouldRun = ratio >= 0.8 && total > 0;

  useEffect(() => {
    if (!shouldRun) return;
    if (auditSlot?.loading) return;
    if (auditSlot?.audit) return;
    if (auditSlot?.error) return;
    void requestAudit(homework.id);
  }, [shouldRun, auditSlot, homework.id, requestAudit]);

  if (!shouldRun) return null;

  const flags = (auditSlot?.audit?.flags ?? []).filter((f) => !dismissed[f.taskId]);

  return (
    <section className="rounded-md border border-rule bg-paper-2/40 p-3">
      <header className="flex items-baseline justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 smallcaps-ink text-[#8a3b2b]">
          <Icon name="ai" size={13} />
          Outcome audit
        </span>
        <button
          type="button"
          onClick={() => void requestAudit(homework.id)}
          disabled={!!auditSlot?.loading}
          className="btn-ghost text-[10.5px]"
          title="Re-run the audit"
        >
          <Icon name="refresh" size={11} className="mr-1" />
          {auditSlot?.loading ? "Auditing…" : "Recheck"}
        </button>
      </header>
      {auditSlot?.loading && !auditSlot.audit ? (
        <Instruction className="mt-2">
          Cross-checking captured outcomes against the patient logs…
        </Instruction>
      ) : auditSlot?.error ? (
        <Instruction className="mt-2 text-[#7a3220]">
          Couldn't reach the copilot: {auditSlot.error}.
        </Instruction>
      ) : flags.length === 0 ? (
        <Instruction className="mt-2">
          No mismatches found — captured outcomes line up with the patient logs.
        </Instruction>
      ) : (
        <ul className="mt-2 space-y-2">
          {flags.map((f) => {
            const task = homework.tasks.find((t) => t.id === f.taskId);
            if (!task) return null;
            const ref = taskRefId(homework, task);
            return (
              <li
                key={f.taskId}
                className="rounded-sm border border-[#c08b78]/55 bg-[#f7e6dc] px-2 py-1.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-serif text-[13px] font-medium text-ink truncate">
                    {task.title}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-widest text-ink-3">
                    {ref}
                  </span>
                </div>
                <p className="mt-0.5 font-serif text-[12.5px] leading-snug text-ink-2">
                  {f.reason}
                </p>
                {task.outcome ? (
                  <p className="mt-1 border-l-2 border-rule-strong pl-2 font-serif italic text-[12px] text-ink-3">
                    Captured: {task.outcome}
                  </p>
                ) : null}
                <div className="mt-1.5 flex justify-end gap-1">
                  <button
                    type="button"
                    data-track-action="eval.audit_flag.dismiss"
                    onClick={() => dismissFlag(homework.id, f.taskId)}
                    className="btn-ghost text-[10.5px]"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isCard) {
                        setEvaluateReviewTaskId(f.taskId);
                      } else {
                        openSectionAndScroll(
                          homework.id,
                          task.category,
                          ref,
                        );
                      }
                    }}
                    className="btn-accent text-[10.5px]"
                  >
                    Revise
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}


function Tick({ filled }: { filled: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center border",
        filled ? "border-ink bg-ink text-paper" : "border-rule-strong bg-paper",
      )}
    >
      {filled ? <Icon name="check" size={9} /> : null}
    </span>
  );
}
