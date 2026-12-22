import clsx from "clsx";
import { useEffect } from "react";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { StatusDot } from "@/components/homework/StatusDot";
import { Disclosure } from "@/components/ui/Disclosure";
import { Icon } from "@/components/ui/Icon";
import { AiButton } from "@/components/ai/AiButton";
import { summarizeLog } from "@/components/homework/PatientResponseView";
import { ProgressTicks } from "@/components/ui/ProgressArc";
import { SectionVerdictPill } from "@/components/homework/SectionVerdictPill";
import { TaskEvaluationPanel } from "@/components/homework/TaskEvaluationPanel";
import { categoryMeta } from "@/lib/categories";
import { useDragSource } from "@/lib/dragToAi";
import {
  aggregatePatientProgress,
  formatProgressRatio,
  patientCompletion,
  progressAriaLabel,
} from "@/lib/patientProgress";
import { refDataAttr, taskRefId } from "@/lib/refs";
import { useIsConciseUi } from "@/lib/uiDensity";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { Homework, HomeworkTask, TaskCategory, TaskStatus } from "@/types";

interface HomeworkSectionProps {
  homework: Homework;
  category: TaskCategory;
  tasks: HomeworkTask[];
  note?: string;
  readOnly?: boolean;
  dimmed?: boolean;
  startIndex?: number;
  onTaskStatusChange?: (taskId: string, status: TaskStatus) => void;
  onTaskOutcomeChange?: (taskId: string, outcome: string) => void;
  onSectionNoteChange?: (note: string) => void;
}

function TaskRow({
  homework,
  task,
  num,
  readOnly,
  sectionExpanded,
  onTaskStatusChange,
  onTaskOutcomeChange,
}: {
  homework: Homework;
  task: HomeworkTask;
  num: number;
  readOnly?: boolean;
  /** When the parent section disclosure is open, show patient logs & outcomes. */
  sectionExpanded: boolean;
  onTaskStatusChange?: (taskId: string, status: TaskStatus) => void;
  onTaskOutcomeChange?: (taskId: string, outcome: string) => void;
}) {
  const ref = taskRefId(homework, task);
  const openComposer = useDashboardStore((s) => s.openComposer);
  const removeTaskInPlace = useDashboardStore((s) => s.removeTaskInPlace);
  const phase = useDashboardStore((s) => s.phase);
  const highlightedRef = useDashboardStore((s) => s.highlightedRef);
  const isHighlighted =
    highlightedRef?.kind === "task" && highlightedRef.id === ref;
  const hasOutcome = !!(task.outcome ?? "").trim();
  const needsOutcome = phase === "evaluate" && !readOnly && !hasOutcome;

  const logSummary = summarizeLog(task);
  const patientProg = patientCompletion(task);
  const patientComplete =
    patientProg !== null &&
    patientProg.total > 0 &&
    patientProg.done >= patientProg.total;

  const taskDrag = useDragSource({
    kind: "task",
    id: task.id,
    label: task.title,
    refTag: `[[t:${ref}]]`,
    excerpt:
      task.detail ||
      logSummary ||
      task.patientResponse ||
      task.outcome ||
      undefined,
  });

  return (
    <li
      {...taskDrag}
      data-ref={refDataAttr({ kind: "task", id: ref })}
      className={clsx(
        "border-b border-rule last:border-b-0 transition cursor-grab active:cursor-grabbing",
        isHighlighted && "ring-1 ring-accent ring-inset bg-paper",
        needsOutcome && "ring-1 ring-rule-strong ring-inset",
      )}
    >
      <div className="group flex items-center gap-1 pr-2">
        <div className="flex h-8 flex-1 items-center gap-3 px-3 py-0 leading-snug">
          <span className="w-7 shrink-0 font-mono text-[11px] tabular-nums text-ink-3">
            {String(num).padStart(2, "0")}.
          </span>
          {patientProg ? (
            <ProgressTicks
              done={patientProg.done}
              total={patientProg.total}
              className="shrink-0"
              ariaLabel={progressAriaLabel(
                patientProg.done,
                patientProg.total,
                true,
              )}
            />
          ) : (
            <StatusDot status={task.status} />
          )}
          <span
            className={clsx(
              "min-w-0 flex-1 truncate font-serif text-[14px] text-ink",
              (patientComplete || task.status === "done") && "line-through text-ink-3",
            )}
          >
            {task.title}
          </span>
          {patientProg ? (
            <span
              className="hidden shrink-0 font-mono text-[10px] tabular-nums text-ink-2 sm:inline"
              title="Patient completion"
            >
              {formatProgressRatio(patientProg.done, patientProg.total)}
            </span>
          ) : null}
          {needsOutcome ? (
            <span className="hidden font-mono text-[9.5px] uppercase tracking-widest text-ink-3 sm:inline">
              awaiting
            </span>
          ) : phase === "evaluate" && hasOutcome ? (
            <span className="hidden font-mono text-[9.5px] uppercase tracking-widest text-ink-3 sm:inline">
              captured
            </span>
          ) : null}
        </div>
        {!readOnly ? (
          <div className="flex shrink-0 items-center gap-1 opacity-0 transition group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openComposer({ kind: "task", targetId: task.id });
              }}
              className="rounded-md p-1 text-ink-3 hover:text-ink"
              title="Edit task"
            >
              <Icon name="edit" size={12} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm(`Remove "${task.title}"?`)) {
                  removeTaskInPlace(homework.id, task.id);
                }
              }}
              className="rounded-md p-1 text-ink-3 hover:text-ink"
              title="Remove task"
            >
              <Icon name="trash" size={12} />
            </button>
          </div>
        ) : null}
      </div>

      {sectionExpanded ? (
        <div className="border-t border-rule bg-paper px-3 pb-3 pt-1">
          <TaskEvaluationPanel
            homework={homework}
            task={task}
            readOnly={readOnly}
            onTaskStatusChange={onTaskStatusChange}
            onTaskOutcomeChange={onTaskOutcomeChange}
          />
        </div>
      ) : null}
    </li>
  );
}

export function HomeworkSection({
  homework,
  category,
  tasks,
  note,
  readOnly,
  dimmed,
  startIndex = 0,
  onTaskStatusChange,
  onTaskOutcomeChange,
  onSectionNoteChange,
}: HomeworkSectionProps) {
  const meta = categoryMeta(category);
  const sectionProgress = aggregatePatientProgress(tasks);
  const { done, fromPatientLog } = sectionProgress;
  const progressTotal = sectionProgress.total;
  const sectionKey = `${homework.id}:${category}`;
  const sectionOpen = useDashboardStore((s) => s.sectionOpen[sectionKey]);
  const setSectionOpen = useDashboardStore((s) => s.setSectionOpen);
  const activeSectionCategory = useDashboardStore((s) => s.activeSectionCategory);
  const highlightedRef = useDashboardStore((s) => s.highlightedRef);
  const phase = useDashboardStore((s) => s.phase);
  const evaluateFocusCategory = useDashboardStore((s) => s.evaluateFocusCategory);
  const isConcise = useIsConciseUi();
  const openComposer = useDashboardStore((s) => s.openComposer);
  const briefSection = useDashboardStore(
    (s) =>
      s.evaluationBriefs[homework.id]?.brief?.sections.find(
        (sv) => sv.category === category,
      ),
  );

  const hasMissingOutcome = tasks.some((t) => !(t.outcome ?? "").trim());
  // Concise: collapse sections by default; during evaluate only expand the focused category.
  const defaultOpen = isConcise
    ? phase === "evaluate" && evaluateFocusCategory === category
    : phase === "evaluate" && hasMissingOutcome;
  const open = sectionOpen ?? defaultOpen;
  const isActive = activeSectionCategory === category;
  const sectionHighlighted =
    highlightedRef?.kind === "section" && highlightedRef.id === category;

  useEffect(() => {
    if (sectionHighlighted) setSectionOpen(sectionKey, true);
  }, [sectionHighlighted, sectionKey, setSectionOpen]);

  const sectionDrag = useDragSource({
    kind: "section",
    id: category,
    label: `${meta.label} section`,
    refTag: `[[s:${category}]]`,
    excerpt: meta.blurb,
  });

  const sectionNoteDrag = useDragSource(
    note
      ? {
          kind: "section_note",
          id: `${homework.id}:${category}`,
          label: `${meta.label} section note`,
          excerpt: note,
        }
      : null,
  );

  return (
    <div
      {...sectionDrag}
      id={`section-${category}`}
      className={clsx(
        "scroll-mt-24 transition-opacity cursor-grab active:cursor-grabbing",
        (isActive || sectionHighlighted) && "ring-1 ring-rule-strong",
        dimmed && "opacity-40",
      )}
      data-ref={refDataAttr({ kind: "section", id: category })}
    >
      <Disclosure
        open={open}
        onOpenChange={(v) => setSectionOpen(sectionKey, v)}
        className={clsx(
          "paper-tab border-l-[2px]",
          isActive || sectionHighlighted ? "border-l-ink" : "border-l-transparent",
        )}
        header={
          <>
            <CategoryGlyph category={category} size={20} emphasized={isActive} />
            <span className="smallcaps-ink">{meta.label}</span>
            <span
              className="font-mono text-[10px] tabular-nums text-ink-3"
              title={
                fromPatientLog
                  ? "Patient log completion in this section"
                  : "Tasks marked done"
              }
            >
              {formatProgressRatio(done, progressTotal)}
            </span>
            <ProgressTicks
              done={done}
              total={progressTotal}
              ariaLabel={progressAriaLabel(done, progressTotal, fromPatientLog)}
            />
          </>
        }
        headerClassName="gap-2"
        bodyClassName="border-t border-rule"
      >
        <div className="flex items-baseline gap-2 px-3 pt-2">
          <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <p className="font-serif italic text-[12px] text-ink-3">{meta.blurb}</p>
            {tasks.length >= 3 ||
            tasks.some((t) => t.patientResponse || (t.log && t.log.length > 0)) ? (
              <AiButton
                mode="summary"
                label="Summarize section"
                title={`Summarize the ${meta.label} section`}
                prompt={`In 1–3 short bullets, summarize the ${meta.label} section of this homework — what was asked, what the patient reported, and where things stand.`}
              />
            ) : null}
          </div>
          {!readOnly ? (
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => openComposer({ kind: "section", category })}
                className="rounded-md p-1 text-ink-3 hover:text-ink"
                title="Edit section note"
              >
                <Icon name="edit" size={12} />
              </button>
              <button
                type="button"
                onClick={() => openComposer({ kind: "newTask", category })}
                className="btn-ghost text-[11px]"
                title="Add task to this section"
              >
                <Icon name="plus" size={11} className="mr-1" /> Task
              </button>
            </div>
          ) : null}
        </div>

        {(phase === "evaluate" || phase === "iterate") ? (
          <SectionVerdictPill
            homework={homework}
            category={category}
            draft={briefSection?.verdict}
            status={briefSection?.status}
            confidenceNote={briefSection?.confidenceNote}
          />
        ) : null}

        {note !== undefined ? (
          <div
            {...sectionNoteDrag}
            className={clsx(
              "mx-3 mb-2 border-l-2 border-ink pl-2",
              note && "cursor-grab active:cursor-grabbing",
            )}
          >
            <div className="mb-0.5 flex items-center justify-between gap-2">
              <div className="smallcaps">Section note</div>
              {!readOnly ? (
                <AiButton
                  mode="assist"
                  label="Draft"
                  title="Draft section guidance"
                  prompt={`Draft a short guidance line (max 20 words) for the ${meta.label} section of this homework. Address the patient. Return only the line.`}
                  onAccept={(v) => onSectionNoteChange?.(v)}
                />
              ) : null}
            </div>
            {readOnly ? (
              <p className="font-serif italic text-[13px] text-ink-2 whitespace-pre-wrap">
                {note || "—"}
              </p>
            ) : (
              <textarea
                value={note}
                onChange={(e) => onSectionNoteChange?.(e.target.value)}
                rows={1}
                placeholder="Optional guidance for the patient…"
                className="w-full resize-none bg-transparent font-serif italic text-[13px] text-ink-2 outline-none placeholder:text-ink-3"
                onDragStart={(e) => e.stopPropagation()}
              />
            )}
          </div>
        ) : null}

        <ol>
          {tasks.map((t, i) => (
            <TaskRow
              key={t.id}
              homework={homework}
              task={t}
              num={startIndex + i + 1}
              readOnly={readOnly}
              sectionExpanded={open}
              onTaskStatusChange={onTaskStatusChange}
              onTaskOutcomeChange={onTaskOutcomeChange}
            />
          ))}
        </ol>
      </Disclosure>
    </div>
  );
}
