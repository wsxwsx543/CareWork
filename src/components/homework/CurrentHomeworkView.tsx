import { useEffect, useMemo, useRef } from "react";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { AiButton } from "@/components/ai/AiButton";
import { Instruction } from "@/components/ui/Instruction";
import { ProgressTicks } from "@/components/ui/ProgressArc";
import {
  aggregatePatientProgress,
  formatProgressRatio,
  progressAriaLabel,
} from "@/lib/patientProgress";
import { SyntheticReviewProgress } from "@/components/homework/SyntheticReviewProgress";
import { HomeworkSection } from "@/components/homework/HomeworkSection";
import { SectionSpine } from "@/components/homework/SectionSpine";
import { EvaluationHeadline } from "@/components/homework/EvaluationHeadline";
import { sectionOrder } from "@/lib/categories";
import { iterationMeta } from "@/lib/iteration";
import { DensitySection } from "@/components/ui/DensitySection";
import { useDragSource } from "@/lib/dragToAi";
import { needsEvaluation } from "@/lib/evaluation";
import { useIsConciseUi } from "@/lib/uiDensity";
import {
  useDashboardStore,
  useFocusedHomework,
  useHomeworkForSelectedPatient,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import type { HomeworkTask, TaskCategory } from "@/types";

function formatLong(d?: string) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString(undefined, {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return d;
  }
}

function shortDate(d?: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function CurrentHomeworkView() {
  const homework = useFocusedHomework();
  const patient = useSelectedPatient();
  const history = useHomeworkForSelectedPatient();
  const toggleTask = useDashboardStore((s) => s.toggleTask);
  const setTaskOutcome = useDashboardStore((s) => s.setTaskOutcome);
  const setSectionNote = useDashboardStore((s) => s.setSectionNote);
  const setPhase = useDashboardStore((s) => s.setPhase);
  const openComposer = useDashboardStore((s) => s.openComposer);
  const updatePacketHeader = useDashboardStore((s) => s.updatePacketHeader);
  const phase = useDashboardStore((s) => s.phase);
  const evaluateFocusCategory = useDashboardStore((s) => s.evaluateFocusCategory);
  const isConcise = useIsConciseUi();

  const grouped = useMemo<Partial<Record<TaskCategory, HomeworkTask[]>>>(() => {
    const out: Partial<Record<TaskCategory, HomeworkTask[]>> = {};
    if (!homework) return out;
    for (const t of homework.tasks) {
      const arr = out[t.category] ?? [];
      arr.push(t);
      out[t.category] = arr;
    }
    return out;
  }, [homework]);

  // Direction-aware swap animation: forward (right) when moving to a newer
  // packet, backward (left) when stepping to an older one. Snapshot the prior
  // version in refs so the next render can compare before the effect updates
  // them on commit. Declared above the early return so hooks order is stable.
  const prevVersionRef = useRef<number | undefined>(undefined);
  const prevIdRef = useRef<string | undefined>(undefined);
  const swapDirection: "right" | "left" = (() => {
    if (!homework) return "right";
    if (prevIdRef.current === homework.id) return "right";
    if (prevVersionRef.current === undefined) return "right";
    return homework.version >= prevVersionRef.current ? "right" : "left";
  })();
  useEffect(() => {
    if (!homework) return;
    prevVersionRef.current = homework.version;
    prevIdRef.current = homework.id;
  }, [homework?.id, homework?.version]);

  // IMPORTANT: useDragSource calls must run on every render (no conditional
  // early return before them) to keep hook order stable. When there is no
  // focused homework we pass null payloads, which the hook accepts.
  const packetDrag = useDragSource(
    homework
      ? {
          kind: "packet",
          id: homework.id,
          label: `Homework ${homework.title} (v${homework.version})`,
          excerpt: homework.summary,
        }
      : null,
  );
  const packetSummaryDrag = useDragSource(
    homework
      ? {
          kind: "packet_summary",
          id: homework.id,
          label: `${homework.title} — summary`,
          excerpt: homework.summary,
        }
      : null,
  );
  const clinicianNoteDrag = useDragSource(
    homework && homework.clinicianNote
      ? {
          kind: "clinician_note",
          id: homework.id,
          label: `${homework.title} — clinician note`,
          excerpt: homework.clinicianNote,
        }
      : null,
  );
  const iterationNoteDrag = useDragSource(
    homework && homework.iterationNote
      ? {
          kind: "iteration_note",
          id: homework.id,
          label: `${homework.title} — iteration note`,
          excerpt: homework.iterationNote,
        }
      : null,
  );

  if (!homework) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[32rem] scroll-pb-[32rem]">
        <div className="flex flex-1 flex-col items-center justify-center border-y border-rule-strong py-16 text-center">
          <div className="smallcaps">Homework — not yet issued</div>
          <h2 className="mt-3 font-serif text-[26px] font-medium text-ink">
            A blank page.
          </h2>
          <p className="mx-auto mt-2 max-w-md font-serif italic text-[14px] text-ink-2">
            No homework yet for {patient?.name ?? "this patient"} — click{" "}
            <span className="font-semibold not-italic">Create</span> on the bar below to
            compose the first one.
          </p>
          <button onClick={() => setPhase("create")} className="btn-primary mt-6">
            Draft homework
          </button>
        </div>
      </div>
    );
  }

  const isActive = homework.status === "active";
  const packetProgress = aggregatePatientProgress(homework.tasks);
  const { done, fromPatientLog } = packetProgress;
  const progressTotal = packetProgress.total;
  const itMeta = iterationMeta(homework.iterationType);
  const parent = homework.parentId ? history.find((h) => h.id === homework.parentId) : undefined;
  const revertSrc = homework.revertedFromId
    ? history.find((h) => h.id === homework.revertedFromId)
    : undefined;

  // Order tasks by category (sectionOrder) for stable mono numbering.
  const orderedSections = sectionOrder
    .map((c) => ({ c, tasks: grouped[c] ?? [] }))
    .filter((s) => s.tasks.length > 0);

  let runningCount = 0;
  const flagForEval = needsEvaluation(homework, patient);

  return (
    <article
      key={homework.id}
      className={clsx(
        "paper-sheet relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-[32rem] scroll-pb-[32rem]",
        swapDirection === "right" ? "animate-paper-swap-right" : "animate-paper-swap-left",
        flagForEval && "ring-2 ring-accent/40",
      )}
    >
      <div className="pin-holes">
        <span />
        <span />
        <span />
      </div>
      <div className="paper-sheet-body">
      {/* Cover sheet */}
      <header {...packetDrag} className="border-b border-rule cursor-grab active:cursor-grabbing">
        <div className="relative px-2 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <div className="smallcaps-ink">
              Homework No.{" "}
              <span className="font-mono">
                {String(homework.version).padStart(3, "0")}
              </span>
              {parent ? (
                <>
                  {" · "}
                  <span className="font-serif italic font-medium text-ink-2">
                    {homework.iterationType === "refine" && "refined from "}
                    {homework.iterationType === "pivot" && "pivoted from "}
                    {homework.iterationType === "revert" && "reverted to "}
                    No.{" "}
                    <span className="font-mono">
                      {String((revertSrc ?? parent).version).padStart(3, "0")}
                    </span>
                  </span>
                </>
              ) : null}
            </div>
            <div className="flex items-center gap-3">
              {flagForEval ? (
                <button
                  type="button"
                  onClick={() => setPhase("evaluate")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-accent transition hover:bg-accent/20"
                  title={
                    homework.dueAt
                      ? `Past check-in date (${shortDate(homework.dueAt)}). Click to evaluate.`
                      : "Ready for evaluation"
                  }
                >
                  <span className="inline-flex h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  Ready for evaluation
                </button>
              ) : null}
              <div className="font-serif italic text-[12.5px] text-ink-3">
                {isActive ? "presently active" : itMeta.verb + ", archived"}
              </div>
              {isActive ? (
                <button
                  type="button"
                  onClick={() => openComposer({ kind: "packet" })}
                  className="btn-ghost text-[11px]"
                  title="Edit homework header"
                >
                  <Icon name="edit" size={11} className="mr-1" /> Edit
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1
              className={clsx(
                "font-serif font-medium leading-tight tracking-tight text-ink",
                isConcise ? "text-[24px]" : "text-[28px]",
              )}
            >
              {homework.title}
            </h1>
            {!isConcise ? (
            <AiButton
              mode="summary"
              label="Summarize homework"
              title="Summarize the entire homework"
              prompt="In 3–4 short markdown bullets, summarize the current homework: what it asks of the patient, where each section stands, and what jumps out as needing attention before the next visit."
              />
            ) : null}
          </div>

          {phase === "evaluate" ? (
            isConcise ? (
              <div className="mt-2">
                <DensitySection title="Evaluation brief" defaultOpen={false}>
                  <EvaluationHeadline />
                </DensitySection>
              </div>
            ) : (
              <div className="mt-2">
                <EvaluationHeadline />
              </div>
            )
          ) : null}

          <DensitySection title="Homework details" defaultOpen={false}>
          {isConcise ? (
            <AiButton
              mode="summary"
              label="Summarize homework"
              title="Summarize the entire homework"
              prompt="In 3–4 short markdown bullets, summarize the current homework: what it asks of the patient, where each section stands, and what jumps out as needing attention before the next visit."
              className="mb-2"
            />
          ) : null}
          <div
            {...packetSummaryDrag}
            className="mt-2 flex max-w-prose items-start justify-between gap-3 cursor-grab active:cursor-grabbing"
          >
            <p className="font-serif text-[15px] leading-snug text-ink-2">
              {homework.summary}
            </p>
            {isActive ? (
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
              className="mt-2 flex max-w-prose items-start gap-2 pl-3 border-l-[2px] border-ink cursor-grab active:cursor-grabbing"
            >
              <p className="flex-1 font-serif italic text-[14px] leading-snug text-ink-2">
                {homework.clinicianNote}
              </p>
              {isActive ? (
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

          <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-0 sm:grid-cols-4 sm:max-w-2xl">
            <Field label="Issued" value={shortDate(homework.createdAt)} />
            <Field label="Due" value={shortDate(homework.dueAt)} />
            <Field
              label="Items"
              value={
                <span
                  className="font-mono tabular-nums"
                  title={
                    fromPatientLog
                      ? "Patient log completion across all tasks"
                      : "Tasks marked done"
                  }
                >
                  {formatProgressRatio(done, progressTotal)}
                </span>
              }
            />
            <div className="space-y-1">
              <div className="smallcaps">Progress</div>
              <ProgressTicks
                done={done}
                total={progressTotal}
                ariaLabel={progressAriaLabel(done, progressTotal, fromPatientLog)}
              />
            </div>
          </div>
          </DensitySection>
        </div>
      </header>

      {phase !== "evaluate" ? (
        <div className="px-2 pt-3">
          <SyntheticReviewProgress homeworkId={homework.id} />
        </div>
      ) : null}

      {/* Sections: spine + collapsible cards */}
      <div
        className={clsx(
          "flex gap-6",
          isConcise ? "mt-4" : "mt-6",
          !isActive && "opacity-90",
        )}
      >
        {!isConcise ? (
          <SectionSpine
            homework={homework}
            sections={orderedSections.map(({ c, tasks }) => ({
              category: c,
              tasks,
            }))}
          />
        ) : null}
        <div className="min-w-0 flex-1 space-y-3">
        {orderedSections.map(({ c, tasks }) => {
          const startIndex = runningCount;
          runningCount += tasks.length;
          const dimmed =
            phase === "evaluate" &&
            !!evaluateFocusCategory &&
            evaluateFocusCategory !== c;
          return (
            <HomeworkSection
              key={c}
              homework={homework}
              category={c}
              tasks={tasks}
              startIndex={startIndex}
              note={
                homework.sectionNotes?.[c] !== undefined
                  ? homework.sectionNotes[c]
                  : isActive
                  ? ""
                  : undefined
              }
              readOnly={!isActive}
              dimmed={dimmed}
              onTaskStatusChange={(taskId, status) =>
                toggleTask(homework.id, taskId, status)
              }
              onTaskOutcomeChange={(taskId, outcome) =>
                setTaskOutcome(homework.id, taskId, outcome)
              }
              onSectionNoteChange={(note) => setSectionNote(homework.id, c, note)}
            />
          );
        })}
        </div>
      </div>

      {/* Signoff footer — printed form */}
      <footer className={clsx("border-t-2 border-ink pb-2", isConcise ? "mt-6 pt-3" : "mt-10 pt-6")}>
        <DensitySection title="Visit handoff & sign-off" defaultOpen={false}>
          <div className="grid grid-cols-1 gap-x-10 gap-y-6 sm:grid-cols-3">
            <Sign label="Issued by" value={homework.issuedBy ?? "Clinician"} />
            <Sign label="Patient" value={patient?.name ?? "—"} />
            <Sign
              label="Reviewed with patient on"
              value={homework.reviewedAt ? shortDate(homework.reviewedAt) : ""}
            />
          </div>
          <Instruction as="div" className="mt-6">
            Bring this homework to the next visit on {formatLong(patient?.nextVisit)}.
          </Instruction>
        </DensitySection>
      </footer>

      {/* Trailing spacer so the last footer row clears the floating flow dock. */}
      <div className="h-[24rem] shrink-0" aria-hidden />
      </div>
    </article>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="smallcaps">{label}</div>
      <div className="font-serif text-[14px] text-ink">{value}</div>
    </div>
  );
}

function Sign({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="border-b border-ink pb-1.5 font-serif text-[14px] text-ink min-h-[1.5rem]">
        {value || <span className="text-transparent">—</span>}
      </div>
      <div className="mt-1.5 smallcaps">{label}</div>
    </div>
  );
}
