import clsx from "clsx";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { SyntheticReviewProgress } from "@/components/homework/SyntheticReviewProgress";
import { TaskCard } from "@/components/homework/TaskCard";
import {
  TaskEvaluationPanel,
  type TaskEvaluationPanelHandle,
} from "@/components/homework/TaskEvaluationPanel";
import { useDragSource } from "@/lib/dragToAi";
import { useIsConciseUi } from "@/lib/uiDensity";
import { orderedTasks as orderHomeworkTasks, taskRefId } from "@/lib/refs";
import type { HomeworkTask } from "@/types";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";

export function CardEvaluateWizard() {
  const isConcise = useIsConciseUi();
  const homework = useFocusedHomework();
  const reviewTaskId = useDashboardStore((s) => s.evaluateReviewTaskId);
  const goTo = useDashboardStore((s) => s.goToEvaluateReviewTask);
  const panelRef = useRef<TaskEvaluationPanelHandle>(null);
  const toggleTask = useDashboardStore((s) => s.toggleTask);
  const setTaskOutcome = useDashboardStore((s) => s.setTaskOutcome);

  if (!homework) return null;

  const ordered = orderHomeworkTasks(homework);
  if (ordered.length === 0) {
    return (
      <section className="rounded-xl border border-rule-strong bg-paper-2 p-4 shadow-[0_4px_12px_-8px_rgba(23,21,19,0.12)]">
        <div className="smallcaps-ink text-[#8a3b2b]">Evaluation</div>
        <p className="mt-2 font-serif italic text-[13px] text-ink-3">
          This homework has no tasks yet — nothing to evaluate.
        </p>
      </section>
    );
  }

  const currentIdx = Math.max(
    0,
    ordered.findIndex((t) => t.id === reviewTaskId),
  );
  const task = ordered[currentIdx];
  const readOnly = homework.status !== "active";

  const totalCount = ordered.length;
  const capturedCount = ordered.filter(
    (t) => (t.outcome ?? "").trim().length > 0,
  ).length;

  const ref = taskRefId(homework, task);
  const taskDrag = useDragSource({
    kind: "task",
    id: task.id,
    label: task.title,
    refTag: `[[t:${ref}]]`,
    excerpt: [task.detail, task.patientResponse, task.outcome]
      .filter(Boolean)
      .join(" · "),
  });

  return (
    <section
      data-tour="card-evaluate"
      className="rounded-xl border border-rule-strong bg-paper-2 p-4 shadow-[0_4px_12px_-8px_rgba(23,21,19,0.12)]"
    >
      <header className="mb-4 border-b border-rule pb-3">
        <div className="smallcaps-ink text-[#8a3b2b]">Evaluation</div>
        <div className="mt-3">
          <EvaluateTaskCardStrip
            homework={homework}
            orderedTasks={ordered}
            readOnly={readOnly}
          />
        </div>
      </header>

      <div className="flex flex-col gap-4">
        <div
          {...taskDrag}
          className={clsx(taskDrag.draggable && "cursor-grab active:cursor-grabbing")}
        >
          <TaskEvaluationPanel
            ref={panelRef}
            homework={homework}
            task={task}
            readOnly={readOnly}
            hideDetail
            onTaskStatusChange={(taskId, status) =>
              toggleTask(homework.id, taskId, status)
            }
            onTaskOutcomeChange={(taskId, outcome) =>
              setTaskOutcome(homework.id, taskId, outcome)
            }
            onAfterSave={() => goTo(1)}
            canAdvanceAfterSave={currentIdx < totalCount - 1}
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-rule pt-3">
          <SyntheticReviewProgress homeworkId={homework.id} />
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-3">
              Task {currentIdx + 1} of {totalCount}
            </span>
            <span className="font-mono text-[11px] uppercase tracking-widest text-ink-3">
              {capturedCount}/{totalCount} notes saved
            </span>
          </div>

          <nav className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              data-track-action="eval.review_task_prev"
              onClick={() => goTo(-1)}
              disabled={currentIdx === 0}
              className="btn-ghost text-[11px] disabled:opacity-40"
            >
              <Icon name="chevron-left" size={11} className="mr-1" />
              Previous
            </button>
            <button
              type="button"
              data-track-action="eval.review_task_next"
              onClick={() => {
                panelRef.current?.saveCurrent();
                goTo(1);
              }}
              disabled={currentIdx >= totalCount - 1}
              className={clsx(
                "btn-accent text-[11px] disabled:opacity-40",
              )}
            >
              Next task
              <Icon name="chevron-right" size={11} className="ml-1" />
            </button>
          </nav>

          <Instruction className="mt-1">
            Read the patient's response, then leave a clinician note — saved
            notes count toward the progress shown above.
          </Instruction>
          {!isConcise ? (
            <Instruction className="mt-1">
              Use Previous and Next task to move between items, or drag a task into
              the copilot for help summarizing responses.
            </Instruction>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function EvaluateTaskCardStrip({
  homework,
  orderedTasks,
  readOnly,
}: {
  homework: NonNullable<ReturnType<typeof useFocusedHomework>>;
  orderedTasks: HomeworkTask[];
  readOnly: boolean;
}) {
  const evaluateReviewTaskId = useDashboardStore(
    (s) => s.evaluateReviewTaskId,
  );
  const cardRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    if (!evaluateReviewTaskId) return;
    const el = cardRefs.current.get(evaluateReviewTaskId);
    el?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [evaluateReviewTaskId]);

  return (
    <div className="overflow-x-auto pb-2 scroll-smooth">
      <div className="flex w-max min-w-full gap-3">
        {orderedTasks.map((task) => (
          <div
            key={task.id}
            ref={(el) => {
              if (el) cardRefs.current.set(task.id, el);
              else cardRefs.current.delete(task.id);
            }}
            className="h-[160px] w-[240px] shrink-0 snap-start sm:w-[260px]"
          >
            <TaskCard
              task={task}
              homework={homework}
              readOnly={readOnly}
              className="h-full w-full"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
