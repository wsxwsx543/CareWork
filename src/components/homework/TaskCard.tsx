import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { StatusDot } from "@/components/homework/StatusDot";
import { ProgressTicks } from "@/components/ui/ProgressArc";
import { summarizeLog } from "@/components/homework/PatientResponseView";
import { categoryMeta } from "@/lib/categories";
import { useDragSource } from "@/lib/dragToAi";
import {
  patientCompletion,
  progressAriaLabel,
} from "@/lib/patientProgress";
import { refDataAttr, taskRefId } from "@/lib/refs";
import { useIsCardUi } from "@/lib/uiDensity";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";
import type { Homework, HomeworkTask, TaskStatus } from "@/types";

interface TaskCardProps {
  task: HomeworkTask;
  /** Packet used for ref tags / AI linking (defaults to focused homework). */
  homework?: Homework;
  readOnly?: boolean;
  className?: string;
}

function statusLabel(status: TaskStatus): string {
  switch (status) {
    case "done":
      return "Done";
    case "in_progress":
      return "Ongoing";
    case "skipped":
      return "Skipped";
    case "pending":
    default:
      return "Not started";
  }
}

export function TaskCard({ task, homework: homeworkProp, readOnly, className }: TaskCardProps) {
  const isCard = useIsCardUi();
  const focusedHomework = useFocusedHomework();
  const homework = homeworkProp ?? focusedHomework;
  const openModal = useDashboardStore((s) => s.openModal);
  const phase = useDashboardStore((s) => s.phase);
  const cardExpandedTaskId = useDashboardStore((s) => s.cardExpandedTaskId);
  const setCardExpandedTaskId = useDashboardStore(
    (s) => s.setCardExpandedTaskId,
  );
  const evaluateReviewTaskId = useDashboardStore(
    (s) => s.evaluateReviewTaskId,
  );
  const setEvaluateReviewTaskId = useDashboardStore(
    (s) => s.setEvaluateReviewTaskId,
  );
  const highlightedRef = useDashboardStore((s) => s.highlightedRef);
  const taskRef = homework ? taskRefId(homework, task) : null;
  const isRefHighlighted =
    taskRef !== null &&
    highlightedRef?.kind === "task" &&
    highlightedRef.id === taskRef;
  const meta = categoryMeta(task.category);
  const patientProg = patientCompletion(task);
  const logSummary = summarizeLog(task);
  const cardLogSummary = logSummary ? logSummary.split("·")[0].trim() : null;
  const hasOutcome = !!(task.outcome ?? "").trim();

  const taskDrag = useDragSource(
    isCard && homework && taskRef
      ? {
          kind: "task",
          id: task.id,
          label: task.title,
          refTag: `[[t:${taskRef}]]`,
          excerpt:
            task.detail ||
            logSummary ||
            task.patientResponse ||
            task.outcome ||
            undefined,
        }
      : null,
  );

  const patientComplete =
    patientProg !== null &&
    patientProg.total > 0 &&
    patientProg.done >= patientProg.total;

  const isEvaluating = phase === "evaluate";
  const isReviewFocus = isEvaluating && evaluateReviewTaskId === task.id;

  const isSelected =
    isCard && !isEvaluating && cardExpandedTaskId === task.id;

  const handleCardClick = () => {
    if (isEvaluating) {
      setEvaluateReviewTaskId(task.id);
      return;
    }
    if (isCard) {
      setCardExpandedTaskId(isSelected ? null : task.id);
      return;
    }
    if (readOnly) return;
    openModal({ kind: "taskDetail", taskId: task.id });
  };

  const cardInteractive = isCard || !readOnly;

  const cardClassName = clsx(
        "group relative flex w-full flex-col items-stretch gap-3 rounded-md border bg-paper p-4 text-left transition",
        isCard ? "h-[160px] overflow-hidden" : "h-full min-h-[160px]",
        className,
        isReviewFocus || isSelected
          ? "border-ink shadow-[0_8px_24px_-16px_rgba(23,21,19,0.35)]"
          : isRefHighlighted
            ? "border-accent ring-2 ring-accent/35 shadow-[0_8px_24px_-16px_rgba(30,58,138,0.2)]"
            : "border-rule hover:border-ink hover:shadow-[0_8px_24px_-16px_rgba(23,21,19,0.35)]",
        cardInteractive &&
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/50",
      );

  const inner = (
    <>
      <div className="flex items-center gap-2">
        <CategoryGlyph category={task.category} size={20} />
        <span className="smallcaps-ink truncate">{meta.label}</span>
        <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-3">
          {hasOutcome ? (
            <span
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-paper"
              title="Clinician notes saved"
            >
              <Icon name="check" size={11} aria-hidden />
            </span>
          ) : null}
          <StatusDot status={task.status} />
          {statusLabel(task.status)}
        </span>
      </div>

      <div className="min-h-0 flex-1">
        <h3
          className={clsx(
            "font-serif text-[19px] leading-snug text-ink",
            isCard && "line-clamp-2",
            (patientComplete || task.status === "done") && "text-ink-2",
          )}
          title={task.title.trim() || undefined}
        >
          {task.title || (
            <span className="italic text-ink-3">Untitled task</span>
          )}
        </h3>
      </div>

      <div className="flex items-end justify-between gap-3 border-t border-rule pt-2">
        <div className="min-w-0 flex flex-col gap-1">
          {patientProg ? (
            <div className="flex items-center gap-2">
              <ProgressTicks
                done={patientProg.done}
                total={patientProg.total}
                ariaLabel={progressAriaLabel(
                  patientProg.done,
                  patientProg.total,
                  true,
                )}
              />
              <span className="font-mono text-[10px] tabular-nums text-ink-3">
                {isCard ? cardLogSummary : logSummary}
              </span>
            </div>
          ) : (isCard ? cardLogSummary : logSummary) ? (
            <span className="font-mono text-[10px] tabular-nums text-ink-3">
              {isCard ? cardLogSummary : logSummary}
            </span>
          ) : (
            <span className="font-serif italic text-[11.5px] text-ink-3">
              No response yet.
            </span>
          )}
        </div>

        {!readOnly ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="Edit task"
            data-no-ai-send
            onClick={(e) => {
              e.stopPropagation();
              openModal({ kind: "taskEdit", taskId: task.id });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                openModal({ kind: "taskEdit", taskId: task.id });
              }
            }}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-3 opacity-0 transition group-hover:opacity-100 hover:text-ink"
            title="Edit task"
          >
            <Icon name="edit" size={12} /> Edit
          </span>
        ) : null}
      </div>
    </>
  );

  if (!cardInteractive) {
    return <div className={cardClassName}>{inner}</div>;
  }

  const cardButton = (
    <button
      type="button"
      data-no-ai-send
      onClick={handleCardClick}
      className={cardClassName}
    >
      {inner}
    </button>
  );

  if (isCard) {
    return (
      <div
        {...taskDrag}
        data-ref={
          taskRef ? refDataAttr({ kind: "task", id: taskRef }) : undefined
        }
        className={clsx(
          "h-full min-h-0",
          homework && "cursor-grab active:cursor-grabbing",
        )}
      >
        {cardButton}
      </div>
    );
  }

  return cardButton;
}
