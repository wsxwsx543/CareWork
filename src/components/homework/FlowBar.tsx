import clsx from "clsx";
import {
  flowDockButtonBase,
  flowDockButtonConcise,
  flowDockShell,
} from "@/components/homework/flowDockStyles";
import { Icon } from "@/components/ui/Icon";
import type { IconName } from "@/components/ui/Icon";
import {
  useDashboardStore,
  useFocusedHomework,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import { isEvaluated, needsEvaluation } from "@/lib/evaluation";
import { useIsConciseUi } from "@/lib/uiDensity";

type StepId = "create" | "review";

interface StepDef {
  id: StepId;
  label: string;
  icon: IconName;
}

const STEPS: StepDef[] = [
  { id: "create", label: "Create", icon: "plus" },
  { id: "review", label: "Review", icon: "refresh" },
];

export function FlowBar() {
  const isConcise = useIsConciseUi();
  const phase = useDashboardStore((s) => s.phase);
  const setPhase = useDashboardStore((s) => s.setPhase);
  const setComposerOpen = useDashboardStore((s) => s.setComposerOpen);
  const closeComposer = useDashboardStore((s) => s.closeComposer);
  const homework = useFocusedHomework();
  const patient = useSelectedPatient();

  const reviewActive = phase === "evaluate" || phase === "iterate";
  const subStage = phase === "evaluate" ? "Evaluating" : phase === "iterate" ? "Iterating" : null;

  const missing = homework
    ? homework.tasks.filter((t) => !(t.outcome ?? "").trim()).length
    : 0;
  const total = homework?.tasks.length ?? 0;

  // Review gating mirrors the prior Evaluate rule: a packet that has already
  // been reviewed (reviewedAt set) cannot be re-opened. Otherwise the dot
  // pulses when it's reached its check-in date.
  const reviewDisabled = !homework || isEvaluated(homework);
  const reviewPending = needsEvaluation(homework, patient);

  const reviewBadge: string | null = (() => {
    if (!homework) return null;
    if (phase === "iterate") return "iterating";
    if (reviewDisabled) return "done";
    if (total === 0) return null;
    if (missing === 0) return "ready to iterate";
    return `${missing} to assess`;
  })();

  const createBadge: string | null = null;

  const isActive = (id: StepId) =>
    id === "create" ? phase === "create" : reviewActive;
  const badgeFor = (id: StepId) => (id === "create" ? createBadge : reviewBadge);
  const disabledFor = (id: StepId) => id === "review" && reviewDisabled;
  const pulseFor = (id: StepId) =>
    id === "review" && reviewPending && !reviewActive;

  return (
    <nav aria-label="Phase flow" className={flowDockShell}>
      {STEPS.map((step, i) => {
        const active = isActive(step.id);
        const tagline = badgeFor(step.id);
        const disabled = disabledFor(step.id);
        const pulse = pulseFor(step.id);
        return (
          <button
            key={step.id}
            type="button"
            data-tour={step.id === "create" ? "flow-create" : "flow-review"}
            disabled={disabled}
            onClick={() => {
              if (disabled) return;
              if (active) {
                setPhase(null);
                closeComposer();
                setComposerOpen(false);
              } else {
                closeComposer();
                if (step.id === "create") {
                  setPhase("create");
                  setComposerOpen(true);
                } else {
                  // Enter Review at the Evaluate sub-stage; the composer
                  // auto-opens via ComposerRail's effect.
                  setPhase("evaluate");
                }
              }
            }}
            title={
              disabled
                ? "This homework has already been reviewed."
                : pulse
                ? "Review this homework — it has reached its check-in date."
                : step.id === "review" && subStage && isConcise
                ? `${subStage} — evaluate progress and plan the next iteration.`
                : step.id === "review"
                ? "Evaluate the patient's progress and plan the next iteration."
                : undefined
            }
            className={clsx(
              flowDockButtonBase,
              isConcise && flowDockButtonConcise,
              i !== STEPS.length - 1 && "border-r border-rule-strong",
              active && "bg-accent text-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]",
              !active && !disabled && "bg-paper text-ink-2 hover:bg-paper-2 hover:text-ink",
              disabled && "bg-paper-2/60 text-ink-3 cursor-not-allowed opacity-60",
            )}
          >
            <span className="relative inline-flex">
              <Icon
                name={step.icon}
                size={18}
                className={clsx(
                  active ? "text-paper" : "text-ink-3 group-hover:text-ink",
                  disabled && "text-ink-3",
                )}
              />
              {pulse ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute -right-1 -top-1 inline-flex h-2 w-2 rounded-full bg-accent ring-2 ring-paper"
                />
              ) : null}
            </span>
            <span className="flex flex-col items-start leading-none">
              <span
                className={clsx(
                  "font-mono font-semibold uppercase tracking-widest",
                  isConcise ? "text-[12px]" : "text-[13.5px]",
                )}
              >
                {step.label}
              </span>
              {step.id === "review" && active && subStage && !isConcise ? (
                <span
                  className={clsx(
                    "mt-0.5 font-serif text-[10.5px] italic",
                    active ? "text-paper/85" : "text-ink-3",
                  )}
                >
                  {subStage}
                </span>
              ) : null}
            </span>
            {tagline ? (
              <span
                className={clsx(
                  "ml-1 rounded-full px-1.5 py-0.5 font-mono text-[10.5px] tracking-wider",
                  active
                    ? "bg-paper/20 text-paper"
                    : "bg-rule/60 text-ink-3",
                )}
              >
                {tagline}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
