import type { ReactNode } from "react";
import { AiButton } from "@/components/ai/AiButton";
import { Icon } from "@/components/ui/Icon";
import { DensitySection } from "@/components/ui/DensitySection";
import { ProgressTicks } from "@/components/ui/ProgressArc";
import { useDragSource } from "@/lib/dragToAi";
import {
  aggregatePatientProgress,
  formatProgressRatio,
  progressAriaLabel,
} from "@/lib/patientProgress";
import { needsEvaluation } from "@/lib/evaluation";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { Homework, Patient } from "@/types";

function shortDate(d?: string) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return d;
  }
}

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="smallcaps">{label}</div>
      <div className="font-serif text-[14px] text-ink">{value}</div>
    </div>
  );
}

export function HomeworkPacketHeader({
  homework,
  patient,
  previewLabel,
  showEvalCta = false,
  allowEdit = false,
}: {
  homework: Homework;
  patient?: Patient;
  /** e.g. "Reusing this packet" when showing a historical preview in iterate. */
  previewLabel?: string;
  showEvalCta?: boolean;
  allowEdit?: boolean;
}) {
  const setPhase = useDashboardStore((s) => s.setPhase);
  const openModal = useDashboardStore((s) => s.openModal);
  const initEvaluateReviewTask = useDashboardStore(
    (s) => s.initEvaluateReviewTask,
  );
  const updatePacketHeader = useDashboardStore((s) => s.updatePacketHeader);

  const isActive = homework.status === "active";
  const flagForEval = showEvalCta && needsEvaluation(homework, patient);
  const progress = aggregatePatientProgress(homework.tasks);
  const canEdit = allowEdit && isActive;

  const packetDrag = useDragSource({
    kind: "packet",
    id: homework.id,
    label: `Homework ${homework.title} (v${homework.version})`,
    excerpt: homework.summary,
  });
  const packetSummaryDrag = useDragSource({
    kind: "packet_summary",
    id: homework.id,
    label: `${homework.title} — summary`,
    excerpt: homework.summary,
  });
  const clinicianNoteDrag = useDragSource(
    homework.clinicianNote
      ? {
          kind: "clinician_note",
          id: homework.id,
          label: `${homework.title} — clinician note`,
          excerpt: homework.clinicianNote,
        }
      : null,
  );
  const iterationNoteDrag = useDragSource(
    homework.iterationNote
      ? {
          kind: "iteration_note",
          id: homework.id,
          label: `${homework.title} — iteration note`,
          excerpt: homework.iterationNote,
        }
      : null,
  );

  return (
    <header
      {...packetDrag}
      className="border-b border-rule px-2 pb-5 pt-2 cursor-grab active:cursor-grabbing"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <div className="smallcaps-ink">
          Homework No.{" "}
          <span className="font-mono">
            {String(homework.version).padStart(3, "0")}
          </span>
          <span className="ml-2 font-serif italic font-normal text-ink-3">
            {previewLabel ??
              (isActive ? "presently active" : "archived")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {flagForEval ? (
            <button
              type="button"
              data-no-ai-send
              onClick={() => {
                setPhase("evaluate");
                initEvaluateReviewTask(homework.id);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-accent transition hover:bg-accent/20"
              title="Ready for evaluation"
            >
              <span className="inline-flex h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              Ready for evaluation
            </button>
          ) : null}
          {canEdit ? (
            <button
              type="button"
              data-no-ai-send
              onClick={() => openModal({ kind: "packetEdit" })}
              className="btn-ghost text-[11px]"
              title="Edit homework"
            >
              <Icon name="edit" size={11} className="mr-1" /> Edit
            </button>
          ) : null}
        </div>
      </div>

      <h1 className="mt-1 font-serif text-[26px] font-medium leading-tight tracking-tight text-ink">
        {homework.title}
      </h1>

      <DensitySection title="Homework details" defaultOpen={false}>
        <AiButton
          mode="summary"
          label="Summarize homework"
          title="Summarize the entire homework"
          prompt="In 3–4 short markdown bullets, summarize the current homework: what it asks of the patient, where each section stands, and what jumps out as needing attention before the next visit."
          className="mb-2"
        />
        <div
          {...packetSummaryDrag}
          className="flex max-w-prose items-start justify-between gap-3 cursor-grab active:cursor-grabbing"
        >
          <p className="font-serif text-[14px] leading-snug text-ink-2">
            {homework.summary}
          </p>
          {canEdit ? (
            <AiButton
              mode="assist"
              label="Tighten"
              title="Rewrite the homework summary"
              prompt="Rewrite the homework summary in 1–2 sentences. Keep clinical specifics. Plain text only."
              onAccept={(v) => updatePacketHeader(homework.id, { summary: v })}
              className="shrink-0"
            />
          ) : null}
        </div>

        {homework.clinicianNote ? (
          <div
            {...clinicianNoteDrag}
            className="mt-2 flex max-w-prose items-start gap-2 border-l-[2px] border-ink pl-3 cursor-grab active:cursor-grabbing"
          >
            <p className="flex-1 font-serif italic text-[14px] leading-snug text-ink-2">
              {homework.clinicianNote}
            </p>
            {canEdit ? (
              <AiButton
                mode="summary"
                label="Summarize"
                title="Summarize the clinician note"
                prompt="Summarize the clinician note in 1 short bullet (max 14 words)."
                className="shrink-0"
              />
            ) : null}
          </div>
        ) : null}

        {homework.iterationNote ? (
          <p
            {...iterationNoteDrag}
            className="mt-2 max-w-prose marginalia leading-snug cursor-grab active:cursor-grabbing"
          >
            — {homework.iterationNote}
          </p>
        ) : null}

        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4 sm:max-w-2xl">
          <Field label="Issued" value={shortDate(homework.createdAt)} />
          <Field label="Due" value={shortDate(homework.dueAt)} />
          <Field
            label="Items"
            value={
              <span
                className="font-mono tabular-nums text-[13px]"
                title={
                  progress.fromPatientLog
                    ? "Patient log completion across all tasks"
                    : "Tasks marked done"
                }
              >
                {formatProgressRatio(progress.done, progress.total)}
              </span>
            }
          />
          <div className="space-y-1">
            <div className="smallcaps">Progress</div>
            <ProgressTicks
              done={progress.done}
              total={progress.total}
              ariaLabel={progressAriaLabel(
                progress.done,
                progress.total,
                progress.fromPatientLog,
              )}
            />
          </div>
        </div>
      </DensitySection>
    </header>
  );
}
