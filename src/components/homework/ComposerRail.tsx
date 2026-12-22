import { useEffect } from "react";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { CreatePanel } from "@/components/homework/CreatePanel";
import { IteratePanel } from "@/components/homework/IteratePanel";
import {
  EvaluationChecklist,
} from "@/components/homework/EvaluationChecklist";
import { InPlaceEditForm } from "@/components/homework/InPlaceEditForm";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";
import { useIsConciseUi } from "@/lib/uiDensity";

const COLLAPSED_WIDTH = 44;
const EXPANDED_WIDTH = 420;

export function ComposerRail() {
  const phase = useDashboardStore((s) => s.phase);
  const composerOpen = useDashboardStore((s) => s.composerOpen);
  const composerIntent = useDashboardStore((s) => s.composerIntent);
  const setComposerOpen = useDashboardStore((s) => s.setComposerOpen);
  const closeComposer = useDashboardStore((s) => s.closeComposer);
  const homework = useFocusedHomework();
  const isConcise = useIsConciseUi();

  useEffect(() => {
    if (phase === "create" || phase === "evaluate" || phase === "iterate")
      setComposerOpen(true);
  }, [phase, setComposerOpen]);

  const isReview = phase === "evaluate" || phase === "iterate";
  const expanded =
    phase === "create" || isReview ? true : composerOpen;

  const phaseTitle = phase === null ? "view" : phase;

  return (
    <aside
      data-tour="composer"
      className={clsx(
        "shrink-0 border-l border-rule bg-paper transition-all duration-200",
      )}
      style={{ width: expanded ? EXPANDED_WIDTH : COLLAPSED_WIDTH }}
    >
      {expanded ? (
        <div className="flex h-full flex-col">
          <header className={clsx("flex items-center justify-between border-b border-rule", isConcise ? "px-3 py-2" : "px-4 py-3")}>
            <div className="min-w-0">
              <div className="smallcaps-ink">
                Composer · {phaseLabel(phaseTitle)}
              </div>
              {composerIntent ? (
                <div className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                  Editing {intentLabel(composerIntent.kind)}
                </div>
              ) : null}
              {isReview ? (
                <ReviewSubStageStepper phase={phase} />
              ) : null}
            </div>
            {phase !== "create" && !isReview ? (
              <button
                type="button"
                onClick={() => {
                  closeComposer();
                  setComposerOpen(false);
                }}
                className="text-ink-3 hover:text-ink"
                title="Collapse composer"
              >
                <Icon name="chevron-right" size={16} />
              </button>
            ) : null}
          </header>

          {phase === "evaluate" ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className={clsx("min-h-0 flex-1 overflow-y-auto pt-4", isConcise ? "px-3" : "px-4")}>
                <div className="space-y-5">
                  {composerIntent && homework ? (
                    <InPlaceEditForm homework={homework} intent={composerIntent} />
                  ) : null}
                  <EvaluationChecklist />
                </div>
              </div>
            </div>
          ) : (
            <div className={clsx("min-h-0 flex-1 overflow-y-auto py-4", isConcise ? "px-3" : "px-4")}>
              {phase === "create" ? (
                <CreatePanel />
              ) : phase === "iterate" ? (
                composerIntent && homework ? (
                  <InPlaceEditForm homework={homework} intent={composerIntent} />
                ) : (
                  <IteratePanel />
                )
              ) : composerIntent && homework ? (
                <InPlaceEditForm homework={homework} intent={composerIntent} />
              ) : (
                <ViewModeHint />
              )}
            </div>
          )}
        </div>
      ) : (
        <CollapsedStrip />
      )}
    </aside>
  );
}

function CollapsedStrip() {
  const setComposerOpen = useDashboardStore((s) => s.setComposerOpen);
  const openComposer = useDashboardStore((s) => s.openComposer);
  const homework = useFocusedHomework();

  return (
    <div className="flex h-full flex-col items-center justify-between border-l-2 border-paper-2 py-3">
      <button
        type="button"
        onClick={() => setComposerOpen(true)}
        title="Expand composer"
        className="rounded-md p-1 text-ink-3 hover:text-ink"
      >
        <Icon name="chevron-left" size={16} />
      </button>
      <div
        className="select-none font-mono text-[10px] uppercase tracking-[0.25em] text-ink-3"
        style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
      >
        Composer · folded
      </div>
      <button
        type="button"
        disabled={!homework}
        onClick={() => homework && openComposer({ kind: "packet" })}
        title="Edit homework"
        className="rounded-md p-1 text-ink-3 hover:text-ink disabled:opacity-40"
      >
        <Icon name="edit" size={14} />
      </button>
    </div>
  );
}

function phaseLabel(p: "create" | "evaluate" | "iterate" | "view"): string {
  return p === "create"
    ? "Create"
    : p === "evaluate"
    ? "Review · Evaluate"
    : p === "iterate"
    ? "Review · Iterate"
    : "View";
}

function ReviewSubStageStepper({
  phase,
}: {
  phase: "create" | "evaluate" | "iterate" | null;
}) {
  const setPhase = useDashboardStore((s) => s.setPhase);
  const onEvaluate = phase === "evaluate";
  const onIterate = phase === "iterate";
  return (
    <div className="mt-1.5 flex items-center gap-1" data-tour="review-stages">
      <SubStageDot
        label="Evaluate"
        active={onEvaluate}
        title={
          onEvaluate
            ? "Currently evaluating"
            : "Back to Evaluate (verdicts and outcomes are saved)"
        }
        onClick={() => {
          if (!onEvaluate) setPhase("evaluate");
        }}
      />
      <Icon name="chevron-right" size={10} className="text-ink-3" />
      <SubStageDot
        label="Iterate"
        active={onIterate}
        title={
          onIterate
            ? "Currently iterating"
            : "Finish evaluation in the rail below to unlock Iterate"
        }
        disabled={!onIterate}
      />
    </div>
  );
}

function SubStageDot({
  label,
  active,
  disabled,
  title,
  onClick,
}: {
  label: string;
  active: boolean;
  disabled?: boolean;
  title?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || !onClick}
      title={title}
      className={clsx(
        "rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest transition",
        active
          ? "bg-accent/85 text-paper"
          : disabled
          ? "bg-paper-2/60 text-ink-3 cursor-default"
          : "bg-paper-2 text-ink-2 hover:text-ink",
      )}
    >
      {label}
    </button>
  );
}

function ViewModeHint() {
  return (
    <div className="space-y-3">
      <div className="smallcaps">Viewing</div>
      <Instruction className="text-[13px] text-ink-2">
        No mode is active. Click <span className="font-semibold not-italic">Create</span>,{" "}
        <span className="font-semibold not-italic">Evaluate</span>, or{" "}
        <span className="font-semibold not-italic">Iterate</span> at the bottom of the page to
        enter a focused workflow.
      </Instruction>
      <Instruction className="text-[12.5px]">
        You can still tap <span className="font-mono not-italic">Edit</span> on any task,
        section, or the cover to make a quick in-place change here.
      </Instruction>
    </div>
  );
}

function intentLabel(kind: "packet" | "section" | "task" | "newTask"): string {
  switch (kind) {
    case "packet":
      return "homework header";
    case "section":
      return "section";
    case "task":
      return "task";
    case "newTask":
      return "new task";
  }
}
