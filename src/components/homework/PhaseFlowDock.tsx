import clsx from "clsx";
import { FlowBar } from "@/components/homework/FlowBar";
import {
  flowDockActive,
  flowDockButtonBase,
  flowDockButtonConcise,
  flowDockCircleButton,
  flowDockDisabled,
  flowDockShell,
} from "@/components/homework/flowDockStyles";
import { Icon } from "@/components/ui/Icon";
import { usePlanNextFlowAction } from "@/components/homework/EvaluationChecklist";
import { useIsConciseUi } from "@/lib/uiDensity";
import { useDashboardStore, useFocusedHomework } from "@/state/useDashboardStore";

export function PhaseFlowDockLeft() {
  const phase = useDashboardStore((s) => s.phase);
  const setPhase = useDashboardStore((s) => s.setPhase);
  const initEvaluateReviewTask = useDashboardStore(
    (s) => s.initEvaluateReviewTask,
  );
  const homework = useFocusedHomework();

  if (phase !== "iterate") return null;

  return (
    <button
      type="button"
      onClick={() => {
        setPhase("evaluate");
        if (homework) initEvaluateReviewTask(homework.id);
      }}
      title="Return to the Evaluate sub-stage"
      aria-label="Return to evaluation"
      className={clsx(flowDockCircleButton, flowDockActive, "border-accent")}
    >
      <Icon name="return" size={20} className="text-paper" aria-hidden />
    </button>
  );
}

export function PhaseFlowDockCenter() {
  return <FlowBar />;
}

export function PhaseFlowDockRight() {
  const isConcise = useIsConciseUi();
  const phase = useDashboardStore((s) => s.phase);
  const iterateFlow = useDashboardStore((s) => s.iterateFlow);
  const createFlow = useDashboardStore((s) => s.createFlow);
  const planNext = usePlanNextFlowAction();

  const btnSize = isConcise ? flowDockButtonConcise : flowDockButtonBase;

  if (phase === "create" && createFlow) {
    return (
      <nav aria-label="Assign new homework" className={flowDockShell}>
        <button
          type="button"
          data-track-action="homework.assign.create"
          disabled={!createFlow.canSubmit}
          onClick={createFlow.onSubmit}
          title={createFlow.submitHint}
          className={clsx(
            btnSize,
            createFlow.canSubmit ? flowDockActive : flowDockDisabled,
          )}
        >
          <Icon
            name="check"
            size={18}
            className={createFlow.canSubmit ? "text-paper" : "text-ink-3"}
          />
          <span
            className={clsx(
              "font-mono font-semibold uppercase tracking-widest",
              isConcise ? "text-[12px]" : "text-[13.5px]",
            )}
          >
            {createFlow.submitLabel}
          </span>
        </button>
      </nav>
    );
  }

  if (phase === "iterate" && iterateFlow) {
    return (
      <nav aria-label="Assign iteration" className={flowDockShell}>
        <button
          type="button"
          data-track-action="homework.assign.iterate"
          disabled={!iterateFlow.canSubmit}
          onClick={iterateFlow.onSubmit}
          title={iterateFlow.submitHint}
          className={clsx(
            btnSize,
            iterateFlow.canSubmit ? flowDockActive : flowDockDisabled,
          )}
        >
          <Icon
            name="check"
            size={18}
            className={iterateFlow.canSubmit ? "text-paper" : "text-ink-3"}
          />
          <span
            className={clsx(
              "font-mono font-semibold uppercase tracking-widest",
              isConcise ? "text-[12px]" : "text-[13.5px]",
            )}
          >
            {iterateFlow.submitLabel}
          </span>
        </button>
      </nav>
    );
  }

  if (phase === "evaluate" && planNext) {
    return (
      <nav aria-label="Plan next iteration" className={flowDockShell} data-tour="flow-plan-next">
        <button
          type="button"
          disabled={!planNext.canPlanNext}
          onClick={planNext.onClick}
          title={planNext.hint}
          className={clsx(
            btnSize,
            planNext.canPlanNext ? flowDockActive : flowDockDisabled,
          )}
        >
          <Icon
            name="chevron-right"
            size={18}
            className={planNext.canPlanNext ? "text-paper" : "text-ink-3"}
          />
          <span
            className={clsx(
              "font-mono font-semibold uppercase tracking-widest",
              isConcise ? "text-[12px]" : "text-[13.5px]",
            )}
          >
            Plan next
          </span>
        </button>
      </nav>
    );
  }

  return null;
}

/** @deprecated Use PhaseFlowDockLeft/Center/Right in AppShell edge layout. */
export function PhaseFlowDock() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <PhaseFlowDockLeft />
      <PhaseFlowDockCenter />
      <PhaseFlowDockRight />
    </div>
  );
}
