import { useEffect, useRef, useState } from "react";
import {
  chunkRows,
  useCardGridColumnCount,
} from "@/components/homework/useCardGridColumnCount";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { TaskCard } from "@/components/homework/TaskCard";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { CreatePanel } from "@/components/homework/CreatePanel";
import { CardEvaluateWizard } from "@/components/homework/CardEvaluateWizard";
import { EvaluationBriefCard } from "@/components/homework/EvaluationBriefCard";
import { HomeworkPacketHeader } from "@/components/homework/HomeworkPacketHeader";
import { SyntheticReviewProgress } from "@/components/homework/SyntheticReviewProgress";
import {
  IterateAnchoredSection,
  IterateControllerProvider,
  IterateWorkspaceSection,
  useIterateController,
} from "@/components/homework/iterateController";
import { IterateSheetPill } from "@/components/homework/IterateSheetPill";
import { TaskDetailPanel } from "@/components/homework/TaskDetailPanel";
import { categoryMeta, sectionOrder } from "@/lib/categories";
import { needsEvaluation } from "@/lib/evaluation";
import {
  useDashboardStore,
  useFocusedHomework,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import type { HomeworkTask, Phase } from "@/types";

const PANEL_TRANSITION_MS = 300;

function PinHoles() {
  return (
    <div className="pin-holes" aria-hidden>
      <span />
      <span />
      <span />
    </div>
  );
}

export function CardHomeworkView() {
  const homework = useFocusedHomework();
  const patient = useSelectedPatient();
  const phase = useDashboardStore((s) => s.phase);
  const setPhase = useDashboardStore((s) => s.setPhase);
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

  if (!homework) {
    if (phase === "create") {
      return (
        <article className="paper-sheet relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-[32rem] scroll-pb-[32rem]">
          <PinHoles />
          <div className="paper-sheet-body flex min-h-0 flex-1 flex-col">
            <section className="px-2 pt-5">
              <div className="smallcaps mb-3">Create homework</div>
              <CreatePanel />
            </section>
            <div className="h-[24rem] shrink-0" aria-hidden />
          </div>
        </article>
      );
    }

    return (
      <article className="paper-sheet relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-[32rem] scroll-pb-[32rem]">
        <PinHoles />
        <div className="paper-sheet-body flex flex-1 flex-col items-center justify-center py-16 text-center">
          <div className="smallcaps">Homework — not yet issued</div>
          <h2 className="mt-3 font-serif text-[26px] font-medium text-ink">
            A blank page.
          </h2>
          <p className="mx-auto mt-2 max-w-md font-serif italic text-[14px] text-ink-2">
            No homework yet for {patient?.name ?? "this patient"} — click{" "}
            <span className="font-semibold not-italic">Create</span> on the bar
            below to compose the first one.
          </p>
          <button
            onClick={() => setPhase("create")}
            className="btn-primary mt-6"
          >
            Draft homework
          </button>
        </div>
      </article>
    );
  }

  const isActive = homework.status === "active";
  const flagForEval = needsEvaluation(homework, patient);

  const orderedTasks = sectionOrder.flatMap((c) =>
    homework.tasks.filter((t) => t.category === c),
  );

  if (phase === "iterate") {
    return (
      <CardIterateScrollView patient={patient} flagForEval={flagForEval} />
    );
  }

  return (
    <article
      key={homework.id}
      className={clsx(
        "paper-sheet relative flex min-h-0 flex-1 flex-col overflow-y-auto pb-[32rem] scroll-pb-[32rem]",
        swapDirection === "right"
          ? "animate-paper-swap-right"
          : "animate-paper-swap-left",
        flagForEval && "ring-2 ring-accent/40",
      )}
    >
      <PinHoles />
      <div className="paper-sheet-body flex min-h-0 flex-1 flex-col">
        <HomeworkPacketHeader
          homework={homework}
          patient={patient}
          showEvalCta
          allowEdit
        />

        {phase !== "evaluate" ? (
          <div className="px-2 pt-3">
            <SyntheticReviewProgress homeworkId={homework.id} />
          </div>
        ) : null}

        <CardHomeworkBody
          phase={phase}
          homework={homework}
          orderedTasks={orderedTasks}
          isActive={isActive}
        />

        <div className="h-[24rem] shrink-0" aria-hidden />
      </div>
    </article>
  );
}

function CardHomeworkBody({
  phase,
  homework,
  orderedTasks,
  isActive,
}: {
  phase: Phase | null;
  homework: NonNullable<ReturnType<typeof useFocusedHomework>>;
  orderedTasks: HomeworkTask[];
  isActive: boolean;
}) {
  const sectionClass = "px-2 pt-5";

  if (phase === "create") {
    return (
      <section className={sectionClass} data-tour="card-create">
        <div className="smallcaps mb-3">Create homework</div>
        <CreatePanel />
      </section>
    );
  }

  if (phase === "evaluate") {
    return (
      <section className={sectionClass}>
        <EvaluationBriefCard />
        <div className="mt-4">
          <CardEvaluateWizard />
        </div>
      </section>
    );
  }

  return (
    <section className={sectionClass}>
      <TaskCardGrid
        homework={homework}
        orderedTasks={orderedTasks}
        isActive={isActive}
      />
    </section>
  );
}

function TaskCardGrid({
  homework,
  orderedTasks,
  isActive,
}: {
  homework: NonNullable<ReturnType<typeof useFocusedHomework>>;
  orderedTasks: HomeworkTask[];
  isActive: boolean;
}) {
  const openModal = useDashboardStore((s) => s.openModal);
  const cardExpandedTaskId = useDashboardStore((s) => s.cardExpandedTaskId);
  const setCardExpandedTaskId = useDashboardStore(
    (s) => s.setCardExpandedTaskId,
  );
  const readOnly = !isActive;

  if (orderedTasks.length === 0) {
    return (
      <div className="border border-dashed border-rule-strong p-8 text-center">
        <p className="font-serif italic text-[14px] text-ink-3">
          No tasks yet. Add one to get started.
        </p>
        {isActive ? (
          <button
            type="button"
            onClick={() => openModal({ kind: "newTask", category: "medication" })}
            className="btn-outline mt-3"
          >
            <Icon name="plus" size={12} className="mr-1" /> Add a task
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <ViewTaskCardGrid
      homework={homework}
      orderedTasks={orderedTasks}
      isActive={isActive}
      readOnly={readOnly}
      cardExpandedTaskId={cardExpandedTaskId}
      onCloseDetail={() => setCardExpandedTaskId(null)}
    />
  );
}

function ViewTaskCardGrid({
  homework,
  orderedTasks,
  isActive,
  readOnly,
  cardExpandedTaskId,
  onCloseDetail,
}: {
  homework: NonNullable<ReturnType<typeof useFocusedHomework>>;
  orderedTasks: HomeworkTask[];
  isActive: boolean;
  readOnly: boolean;
  cardExpandedTaskId: string | null;
  onCloseDetail: () => void;
}) {
  const columnCount = useCardGridColumnCount();
  const rows = chunkRows(orderedTasks, columnCount);
  const lastRow = rows[rows.length - 1];
  const addTileInLastRow =
    isActive && lastRow !== undefined && lastRow.length < columnCount;

  const cardRowGridClass =
    "grid grid-cols-1 auto-rows-[160px] items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3";

  return (
    <div className="space-y-3">
      {rows.map((rowTasks, rowIndex) => (
        <CardRowBand
          key={rowIndex}
          homework={homework}
          rowTasks={rowTasks}
          isLastRow={rowIndex === rows.length - 1}
          addTileInLastRow={rowIndex === rows.length - 1 && addTileInLastRow}
          cardExpandedTaskId={cardExpandedTaskId}
          readOnly={readOnly}
          onCloseDetail={onCloseDetail}
          cardRowGridClass={cardRowGridClass}
        />
      ))}
      {isActive && !addTileInLastRow ? (
        <div className={cardRowGridClass}>
          <div className="h-[160px] min-w-0">
            <AddTaskTile />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CardRowBand({
  homework,
  rowTasks,
  isLastRow,
  addTileInLastRow,
  cardExpandedTaskId,
  readOnly,
  onCloseDetail,
  cardRowGridClass,
}: {
  homework: NonNullable<ReturnType<typeof useFocusedHomework>>;
  rowTasks: HomeworkTask[];
  isLastRow: boolean;
  addTileInLastRow: boolean;
  cardExpandedTaskId: string | null;
  readOnly: boolean;
  onCloseDetail: () => void;
  cardRowGridClass: string;
}) {
  const expandedInRow =
    cardExpandedTaskId !== null &&
    rowTasks.some((t) => t.id === cardExpandedTaskId);
  const [mountedTaskId, setMountedTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (expandedInRow && cardExpandedTaskId) {
      setMountedTaskId(cardExpandedTaskId);
    }
  }, [expandedInRow, cardExpandedTaskId]);

  return (
    <div className="space-y-3">
      <div className={cardRowGridClass}>
        {rowTasks.map((task) => (
          <div key={task.id} className="h-[160px] min-w-0">
            <TaskCard
              task={task}
              homework={homework}
              readOnly={readOnly}
              className="h-full w-full"
            />
          </div>
        ))}
        {isLastRow && addTileInLastRow ? (
          <div className="h-[160px] min-w-0">
            <AddTaskTile />
          </div>
        ) : null}
      </div>
      {mountedTaskId ? (
        <TaskDetailInset
          taskId={mountedTaskId}
          open={expandedInRow}
          onClose={onCloseDetail}
          onExitComplete={() => setMountedTaskId(null)}
        />
      ) : null}
    </div>
  );
}

function TaskDetailInset({
  taskId,
  open,
  onClose,
  onExitComplete,
}: {
  taskId: string;
  open: boolean;
  onClose: () => void;
  onExitComplete?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [renderPanel, setRenderPanel] = useState(open);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (open) {
      setRenderPanel(true);
      return;
    }
    setExpanded(false);
    if (!renderPanel) return;
    const id = window.setTimeout(() => {
      setRenderPanel(false);
      onExitComplete?.();
    }, PANEL_TRANSITION_MS);
    return () => window.clearTimeout(id);
  }, [open, renderPanel, onExitComplete]);

  useEffect(() => {
    if (!open || !renderPanel) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setExpanded(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      setExpanded(false);
    };
  }, [open, renderPanel, taskId]);

  useEffect(() => {
    if (expanded && ref.current) {
      ref.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [expanded, taskId]);

  return (
    <div
      ref={ref}
      className={clsx(
        "grid min-w-0 transition-[grid-template-rows] duration-300 ease-in-out motion-reduce:duration-0",
        expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
      )}
      aria-hidden={!open && !expanded}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          className={clsx(
            "transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none",
            expanded
              ? "opacity-100 translate-y-0"
              : "opacity-0 -translate-y-1",
          )}
        >
          {renderPanel ? (
            <TaskDetailPanel
              key={taskId}
              taskId={taskId}
              onClose={onClose}
              embedded
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
function CardIterateScrollView({
  patient,
  flagForEval,
}: {
  patient: ReturnType<typeof useSelectedPatient>;
  flagForEval: boolean;
}) {
  return (
    <IterateControllerProvider>
      <CardIterateTwoSheets patient={patient} flagForEval={flagForEval} />
    </IterateControllerProvider>
  );
}

function CardIterateTwoSheets({
  patient,
  flagForEval,
}: {
  patient: ReturnType<typeof useSelectedPatient>;
  flagForEval: boolean;
}) {
  const ctrl = useIterateController();
  const display = ctrl.displayHomework;
  const isReusePreview =
    ctrl.mode === "revert" && ctrl.revertSourceId !== null;
  const orderedTasks = sectionOrder.flatMap((c) =>
    display.tasks.filter((t) => t.category === c),
  );

  // Two slides sit side-by-side inside a 200%-wide track that translates left
  // or right. Using `overflow-x: clip` (rather than `auto`) means the carousel
  // does NOT become a vertical scroll container — its natural height matches
  // the visible slide, so the page-level scroller can scroll through it like
  // any other section.
  const [viewing, setViewing] = useState<"next" | "previous">("next");
  const setIterateEditTarget = useDashboardStore((s) => s.setIterateEditTarget);

  useEffect(() => {
    setIterateEditTarget(viewing === "next" ? "workspace" : "reference");
  }, [viewing, setIterateEditTarget]);

  useEffect(
    () => () => setIterateEditTarget(null),
    [setIterateEditTarget],
  );

  // When the previewed homework changes, auto-locate to the appropriate slide:
  //  - Reuse preview (user picked a prior homework from history): land on the
  //    "previous" slide so they see the homework they just selected. They can
  //    still switch back to the workspace via the toggle.
  //  - Otherwise (default iterate flow): land on the "next" slide (workspace).
  useEffect(() => {
    setViewing(isReusePreview ? "previous" : "next");
  }, [display.id, isReusePreview]);

  // Touch / trackpad horizontal swipe — flips the slide just like the toggle
  // button. Vertical gestures pass through to the page scroller untouched.
  const touchStartX = useRef<number | null>(null);
  const wheelAccumX = useRef(0);
  const wheelResetTimer = useRef<number | null>(null);
  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (endX === undefined) return;
    const deltaX = endX - startX;
    if (Math.abs(deltaX) < 40) return;
    if (deltaX > 0) setViewing("previous"); else setViewing("next");
  };
  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.2) return;
    if (Math.abs(e.deltaX) < 4) return;
    wheelAccumX.current += e.deltaX;
    if (wheelResetTimer.current) window.clearTimeout(wheelResetTimer.current);
    if (Math.abs(wheelAccumX.current) > 80) {
      if (wheelAccumX.current < 0) setViewing("previous");
      else setViewing("next");
      wheelAccumX.current = 0;
    } else {
      wheelResetTimer.current = window.setTimeout(() => {
        wheelAccumX.current = 0;
      }, 200);
    }
  };

  const previousLabel = isReusePreview ? "Previous Homework" : "Last Homework";

  const isViewingPrevious = viewing === "previous";
  const isReuseApplyToggle = isReusePreview && isViewingPrevious;
  const toggleLabel = isReuseApplyToggle
    ? "Apply to next homework"
    : isViewingPrevious
      ? "Back to Next Homework"
      : `View ${previousLabel}`;
  const toggleTitle = isReuseApplyToggle
    ? "Return to the next homework workspace to assign"
    : isViewingPrevious
      ? "Slide back to the next homework"
      : `Slide right to view the ${previousLabel.toLowerCase()}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-[32rem] scroll-pb-[32rem]">
      {/* Iteration controls on top — three mode buttons, then AI suggestion. */}
      <section className="shrink-0 px-2 py-1" data-tour="card-iterate">
        <IterateAnchoredSection />
      </section>

      {/* Carousel toggle — single button sitting between the AI suggestion
          card above and the [last | next] carousel below. Label and direction
          flip based on which slide is currently visible. */}
      <div className="shrink-0 flex justify-center px-2">
        <button
          type="button"
          data-track-action={
            isViewingPrevious
              ? "iterate.carousel.view_next"
              : "iterate.carousel.view_previous"
          }
          onClick={() => setViewing(isViewingPrevious ? "next" : "previous")}
          title={toggleTitle}
          className={clsx(
            "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 font-mono text-[11px] uppercase tracking-widest shadow-[0_4px_12px_-8px_rgba(23,21,19,0.35)] transition",
            isReuseApplyToggle
              ? "btn-accent border-accent"
              : "border-rule-strong bg-paper text-ink hover:bg-paper-2",
          )}
        >
          <Icon
            name={isViewingPrevious ? "chevron-right" : "chevron-left"}
            size={12}
            className={isReuseApplyToggle ? "text-paper" : undefined}
            aria-hidden
          />
          {toggleLabel}
        </button>
      </div>

      {/* Tiny carousel position indicator — sits right under the toggle so the
          user always knows where they are along the [previous | next] axis. */}
      <div
        className="pointer-events-none -mt-1 flex shrink-0 justify-center gap-1.5"
        aria-hidden
      >
        <span
          className={clsx(
            "h-1.5 w-1.5 rounded-full transition",
            viewing === "previous" ? "bg-ink" : "bg-ink-3/40",
          )}
        />
        <span
          className={clsx(
            "h-1.5 w-1.5 rounded-full transition",
            viewing === "next" ? "bg-ink" : "bg-ink-3/40",
          )}
        />
      </div>

      {/* Carousel of [last | next] homework, spanning the full natural height
          of the visible slide. */}
      <div
        className="shrink-0 [overflow-x:clip] [overflow-y:visible]"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onWheel={onWheel}
      >
        <div
          className="flex transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{
            width: "200%",
            transform:
              viewing === "next" ? "translateX(-50%)" : "translateX(0)",
          }}
        >
          {/* ── Previous / Last homework slide (left half of track) ── */}
          <div className="w-1/2 shrink-0 px-1">
            <article
              key={display.id}
              className={clsx(
                "paper-sheet relative flex flex-col animate-iterate-enter",
                ctrl.referenceSwapDirection === "right"
                  ? "animate-paper-swap-right"
                  : "animate-paper-swap-left",
                flagForEval && !isReusePreview && "ring-2 ring-accent/40",
              )}
            >
              <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2">
                <IterateSheetPill variant={isReusePreview ? "previous" : "last"} />
              </div>
              <PinHoles />
              <div className="paper-sheet-body flex flex-col pt-14">
                <HomeworkPacketHeader
                  homework={display}
                  patient={patient}
                  previewLabel={
                    isReusePreview ? "reusing this homework" : undefined
                  }
                />
                <section className="px-2 pt-5">
                  <div className="smallcaps mb-3">
                    {isReusePreview
                      ? "Prior homework — preview"
                      : "Current homework — reference"}
                  </div>
                  <TaskCardGrid
                    homework={display}
                    orderedTasks={orderedTasks}
                    isActive={false}
                  />
                </section>
              </div>
            </article>
          </div>

          {/* ── Next homework slide (right half, default view) ── */}
          <div className="w-1/2 shrink-0 px-1">
            <article className="paper-sheet relative flex flex-col">
              <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2">
                <IterateSheetPill variant="next" />
              </div>
              <PinHoles />
              <div className="paper-sheet-body px-2 pb-6 pt-14">
                <IterateWorkspaceSection />
              </div>
            </article>
          </div>
        </div>
      </div>

      {/* Explicit trailing spacer so the user can comfortably scroll the next
          homework workspace above the floating flow dock. */}
      <div className="h-[24rem] shrink-0" aria-hidden />
    </div>
  );
}

function AddTaskTile() {
  const openModal = useDashboardStore((s) => s.openModal);
  return (
    <div className="flex h-full flex-col items-stretch gap-3 p-4">
      <div className="smallcaps">Add task</div>
      <div className="flex-1 grid grid-cols-2 gap-1.5">
        {sectionOrder.map((c) => {
          const meta = categoryMeta(c);
          return (
            <button
              key={c}
              type="button"
              onClick={() => openModal({ kind: "newTask", category: c })}
              className="chip justify-start"
              title={`Add ${meta.label.toLowerCase()} task`}
            >
              <CategoryGlyph category={c} size={14} />
              <span className="truncate">{meta.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
