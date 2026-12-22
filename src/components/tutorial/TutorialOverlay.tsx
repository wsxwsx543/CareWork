import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";
import type { Phase, UiDensity } from "@/types";

const AI_COLOR = "#8a3b2b";

const CARD_WIDTH = 420;
const CARD_GAP = 14;
const EDGE_MARGIN = 16;
/** Rough card height used only to decide above/below placement. */
const CARD_EST_HEIGHT = 360;
const SPOTLIGHT_PAD = 8;

interface TourStep {
  id: string;
  kicker: string;
  title: string;
  body: ReactNode;
  /** CSS selector of the element to spotlight; centered card when absent
   *  (or when the element isn't currently on the page). */
  target?: string;
  /**
   * Drive the app into this phase when the step becomes active.
   * `null` returns to the idle (viewing) state. Omit to leave phase alone.
   */
  phase?: Phase | null;
  /** Prefer docking the card to this side of a tall/wide target. */
  preferSide?: "left" | "right";
}

function AiChip({ children }: { children: ReactNode }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-1.5 py-px align-baseline font-mono text-[9.5px] uppercase tracking-wider"
      style={{
        color: AI_COLOR,
        borderColor: "rgba(138,59,43,0.25)",
        background: "rgba(241,221,210,0.65)",
      }}
    >
      <Icon name="ai" size={9} />
      {children}
    </span>
  );
}

function HowTo({ manual, ai }: { manual: string[]; ai: string[] }) {
  return (
    <div className="mt-3 flex flex-col gap-2.5 border-t border-rule pt-3">
      <div>
        <div className="smallcaps mb-1">Manual</div>
        <ul className="flex flex-col gap-1">
          {manual.map((item) => (
            <li key={item} className="flex gap-2 font-serif text-[13px] leading-snug text-ink-2">
              <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" />
              {item}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <div
          className="mb-1 inline-flex items-center gap-1.5 smallcaps"
          style={{ color: AI_COLOR }}
        >
          <Icon name="ai" size={10} />
          AI-assisted
        </div>
        <ul className="flex flex-col gap-1">
          {ai.map((item) => (
            <li key={item} className="flex gap-2 font-serif text-[13px] leading-snug text-ink-2">
              <span
                className="mt-[7px] h-1 w-1 shrink-0 rounded-full"
                style={{ background: AI_COLOR }}
              />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function LoopDiagram() {
  const phases = ["Create", "Evaluate", "Iterate"];
  return (
    <div className="mt-4 flex flex-col items-center gap-1.5 rounded-md border border-rule bg-paper-2/50 px-3 py-3">
      <div className="flex items-center gap-1.5">
        {phases.map((phase, i) => (
          <Fragment key={phase}>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rule-strong bg-paper px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-ink">
              <span className="text-ink-4 tabular-nums">{i + 1}</span>
              {phase}
            </span>
            {i < phases.length - 1 ? (
              <Icon name="chevron-right" size={12} className="shrink-0 text-ink-4" />
            ) : null}
          </Fragment>
        ))}
        <Icon name="return" size={12} className="shrink-0 text-ink-4" />
      </div>
      <span className="marginalia">one active homework per patient</span>
    </div>
  );
}

function ProceedHint({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 rounded-md border border-accent/30 bg-accent/8 px-3 py-2 font-serif text-[13px] leading-snug text-ink-2">
      <span className="font-mono text-[10px] uppercase tracking-widest text-accent">
        Navigation
      </span>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function P({ children }: { children: ReactNode }) {
  return (
    <p className="font-serif text-[13.5px] leading-relaxed text-ink-2 [&+&]:mt-2">{children}</p>
  );
}

const STEPS: TourStep[] = [
  {
    id: "welcome",
    kicker: "Overview",
    title: "Between-session homework workflow",
    body: (
      <>
        <P>
          CareWork supports <em>between-session care</em>. Each patient has one active{" "}
          <strong>homework</strong> packet: a set of tasks for the interval between visits.
        </P>
        <P>
          The workflow has three stages: <strong>create</strong> the packet,{" "}
          <strong>evaluate</strong> patient progress at check-in, then <strong>iterate</strong> the
          next version. This guide covers each stage.
        </P>
        <LoopDiagram />
      </>
    ),
    phase: null,
  },
  {
    id: "patients",
    kicker: "Layout · Patient list",
    title: "Patient list",
    body: (
      <>
        <P>
          The left panel lists patients. Each patient may have at most one <em>active</em> homework.
          Select a name to open their record.
        </P>
        <P>
          A{" "}
          <span
            aria-hidden
            className="inline-block h-2 w-2 rounded-full align-baseline"
            style={{ background: AI_COLOR }}
          />{" "}
          indicator next to a name means that patient's homework has reached its check-in date and
          is ready for Review.
        </P>
      </>
    ),
    target: '[data-tour="patients"]',
    preferSide: "right",
    phase: null,
  },
  {
    id: "packet",
    kicker: "Layout · Homework",
    title: "Homework tasks",
    body: (
      <>
        <P>
          In Cards view, each task appears as a card (for example medications, labs, exercise, or
          self-report). Cards update as the patient records responses and progress between visits.
        </P>
        <P>
          Select a card to open its detail. Tasks and packets can be dragged into the AI panel to
          attach them as context.
        </P>
      </>
    ),
    target: '[data-tour="homework"]',
    phase: null,
  },
  {
    id: "create-enter",
    kicker: "Workflow · 1 — Create",
    title: "Create homework",
    body: (
      <>
        <P>
          <strong>Purpose:</strong> define concrete, trackable tasks for the patient to complete
          between visits.
        </P>
        <ProceedHint>
          Select <span className="font-mono text-[12px] uppercase">Create</span> on the bottom bar
          to open the create sheet. Select Create again to exit.
        </ProceedHint>
      </>
    ),
    target: '[data-tour="flow-create"]',
    phase: "create",
  },
  {
    id: "create-ai",
    kicker: "Create · AI functions",
    title: "AI-assisted drafting",
    body: (
      <>
        <P>
          Controls marked <AiChip>AI</AiChip> generate draft content. Generated text is not saved
          until you accept it.
        </P>
        <P>
          <em>Draft entire homework with AI</em> produces a full packet (title, rationale, and
          tasks) that you can edit. Tasks can also be added manually.
        </P>
        <HowTo
          manual={[
            "Add tasks from the category tiles and enter title and detail manually.",
            "Set the due / check-in date, then select Assign on the right of the bar.",
          ]}
          ai={[
            "Draft entire homework with AI (highlighted).",
            "Suggest / Tighten / Draft on individual fields.",
            "Describe the plan in the AI panel and apply the proposal.",
          ]}
        />
      </>
    ),
    target: '[data-tour="ai-draft-packet"]',
    phase: "create",
  },
  {
    id: "review-enter",
    kicker: "Workflow · 2 — Review",
    title: "Open Review at check-in",
    body: (
      <>
        <P>
          Review has two sub-stages, in order: <strong>Evaluate</strong> (record outcomes), then{" "}
          <strong>Iterate</strong> (plan the next version). The bar label shows{" "}
          <em>Evaluating</em> or <em>Iterating</em> for the active sub-stage.
        </P>
        <ProceedHint>
          Select <span className="font-mono text-[12px] uppercase">Review</span> on this bar. The
          badge shows how many tasks still need assessment. An indicator on the button (or beside
          the patient) means the check-in date has been reached. The next step opens Evaluate.
        </ProceedHint>
      </>
    ),
    target: '[data-tour="flow-review"]',
    phase: null,
  },
  {
    id: "evaluate-workspace",
    kicker: "Review · Evaluate",
    title: "Evaluate task outcomes",
    body: (
      <>
        <P>
          <strong>Purpose:</strong> review patient responses and record a clinician note for each
          task. The evaluation sheet shows one task at a time. Use Previous / Next task to move
          through the card strip.
        </P>
        <P>
          Evaluate remains active until you select <em>Plan next</em>. That control is required to
          enter Iterate.
        </P>
      </>
    ),
    target: '[data-tour="card-evaluate"]',
    phase: "evaluate",
  },
  {
    id: "evaluate-ai",
    kicker: "Evaluate · AI functions",
    title: "Summarize and draft notes",
    body: (
      <>
        <P>
          On each task, <AiChip>AI</AiChip> controls appear above the patient response and clinician
          notes fields:
        </P>
        <HowTo
          manual={[
            "Read the response and log, then enter and save the outcome manually.",
            "Move between tasks with Previous / Next task.",
          ]}
          ai={[
            "Summarize — short summary of the patient response and log.",
            "Draft — proposed clinician notes for review and acceptance.",
            "The evaluation brief summarizes the full packet.",
          ]}
        />
      </>
    ),
    target: '[data-tour="ai-eval-draft"], [data-tour="ai-eval-summarize"]',
    phase: "evaluate",
  },
  {
    id: "plan-next",
    kicker: "Evaluate → Iterate",
    title: "Proceed to Iterate",
    body: (
      <>
        <P>
          After enough outcomes are recorded (at least half the tasks),{" "}
          <span className="font-mono text-[12px] uppercase">Plan next</span> becomes available. It
          saves verdicts and outcomes, then opens Iterate in a two-sheet layout.
        </P>
        <ProceedHint>
          Iterate is reached only via{" "}
          <span className="font-mono text-[11px] uppercase">
            Review → Evaluate → Plan next → Iterate
          </span>
          . The next step opens Iterate.
        </ProceedHint>
      </>
    ),
    target: '[data-tour="flow-plan-next"]',
    phase: "evaluate",
  },
  {
    id: "iterate-modes",
    kicker: "Review · Iterate",
    title: "Select an iteration mode",
    body: (
      <>
        <P>
          <strong>Purpose:</strong> produce the next homework version from the evaluation, then
          Assign it.
        </P>
        <P>
          Modes: <em>Refine</em> updates the current plan; <em>New Homework</em> starts a different
          plan; <em>Reuse Previous</em> reassigns an earlier version. Use the toggle below to
          compare the previous homework with the next draft.
        </P>
        <ProceedHint>
          This stage is entered via{" "}
          <span className="font-mono text-[11px] uppercase">Plan next</span> after Evaluate. Use
          the return control on the left of the bar to go back to Evaluate if needed.
        </ProceedHint>
      </>
    ),
    target: '[data-tour="iterate-modes"], [data-tour="card-iterate"]',
    phase: "iterate",
  },
  {
    id: "iterate-ai",
    kicker: "Iterate · AI functions",
    title: "Iteration suggestions and refine",
    body: (
      <>
        <P>
          Two <AiChip>AI</AiChip> controls are available here. The suggestion card proposes
          task-level changes from the outcomes (Apply or Undo). In Refine mode,{" "}
          <em>Refine with AI</em> drafts the next packet from the iteration reason.
        </P>
        <HowTo
          manual={[
            "Edit the next-homework sheet and compare it with the previous homework.",
            "Enter the iteration reason, then select Assign on the right of the bar.",
          ]}
          ai={[
            "AI suggested modifications — apply or undo proposed task changes.",
            "Refine with AI (or Draft entire homework in New Homework mode).",
            "Summarize on the diff describes what changed.",
          ]}
        />
      </>
    ),
    target: '[data-tour="ai-iteration-suggestion"], [data-tour="ai-refine"]',
    phase: "iterate",
  },
  {
    id: "copilot",
    kicker: "AI panel",
    title: "AI panel",
    body: (
      <>
        <P>
          This control opens the AI panel. It uses on-screen context, responds to{" "}
          <span className="font-mono text-[12px]">/slash</span> prompts, accepts dragged-in context,
          and can propose homework edits for you to apply or undo.
        </P>
        <P>
          <AiChip>AI</AiChip> controls throughout the interface mark generated assistance. Output
          is not applied until you accept it.
        </P>
      </>
    ),
    target: '[data-tour="ai-toggle"]',
    phase: null,
  },
  {
    id: "done",
    kicker: "End of guide",
    title: "Workflow summary",
    body: (
      <>
        <P>
          Sequence:{" "}
          <span className="font-mono text-[11px] uppercase">
            Create → Review → Evaluate → Plan next → Iterate → Assign
          </span>
          . AI controls can draft content; clinical decisions remain with you.
        </P>
        <P>
          Select <span className="font-mono text-[12px] uppercase">Guide</span> in the top bar to
          open this guide again.
        </P>
      </>
    ),
    target: '[data-tour="tutorial-button"]',
    phase: null,
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function firstMatch(selector: string | undefined): Element | null {
  if (!selector) return null;
  // Support comma-separated fallbacks (first visible match wins).
  for (const part of selector.split(",").map((s) => s.trim())) {
    const nodes = document.querySelectorAll(part);
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return node;
    }
  }
  return null;
}

function cardStyle(
  rect: DOMRect | null,
  preferSide?: "left" | "right",
): CSSProperties {
  const width = Math.min(CARD_WIDTH, window.innerWidth - EDGE_MARGIN * 2);
  if (!rect) {
    return {
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      width,
    };
  }
  const left = clamp(
    rect.left + rect.width / 2 - width / 2,
    EDGE_MARGIN,
    window.innerWidth - width - EDGE_MARGIN,
  );
  const spaceBelow = window.innerHeight - rect.bottom;
  const spaceAbove = rect.top;
  const tall = rect.height > window.innerHeight * 0.45;
  const wide = rect.width > window.innerWidth * 0.4;

  if (tall || wide || preferSide) {
    const sideTop = clamp(
      rect.top + Math.min(rect.height, window.innerHeight) / 2 - CARD_EST_HEIGHT / 2,
      EDGE_MARGIN,
      Math.max(EDGE_MARGIN, window.innerHeight - CARD_EST_HEIGHT - EDGE_MARGIN),
    );
    const spaceRight = window.innerWidth - rect.right;
    const spaceLeft = rect.left;
    const canRight = spaceRight >= width + CARD_GAP + EDGE_MARGIN;
    const canLeft = spaceLeft >= width + CARD_GAP + EDGE_MARGIN;
    if (preferSide === "left" && canLeft) {
      return { top: sideTop, left: rect.left - CARD_GAP - SPOTLIGHT_PAD - width, width };
    }
    if (preferSide === "right" && canRight) {
      return { top: sideTop, left: rect.right + CARD_GAP + SPOTLIGHT_PAD, width };
    }
    if (canRight) {
      return { top: sideTop, left: rect.right + CARD_GAP + SPOTLIGHT_PAD, width };
    }
    if (canLeft) {
      return { top: sideTop, left: rect.left - CARD_GAP - SPOTLIGHT_PAD - width, width };
    }
    if (tall && spaceBelow < CARD_EST_HEIGHT && spaceAbove < CARD_EST_HEIGHT) {
      return { top: "56%", left: "50%", transform: "translate(-50%, -50%)", width };
    }
  }
  if (spaceBelow >= CARD_EST_HEIGHT || spaceBelow >= spaceAbove) {
    if (spaceBelow < CARD_EST_HEIGHT && spaceAbove < CARD_EST_HEIGHT) {
      return { top: "56%", left: "50%", transform: "translate(-50%, -50%)", width };
    }
    return { top: rect.bottom + CARD_GAP, left, width };
  }
  return { bottom: window.innerHeight - rect.top + CARD_GAP, left, width };
}

export function TutorialOverlay({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const restoreRef = useRef<{
    phase: Phase | null;
    density: UiDensity;
    aiOpen: boolean;
  } | null>(null);

  const setPhase = useDashboardStore((s) => s.setPhase);
  const setUiDensity = useDashboardStore((s) => s.setUiDensity);
  const toggleAiDrawer = useDashboardStore((s) => s.toggleAiDrawer);
  const initEvaluateReviewTask = useDashboardStore((s) => s.initEvaluateReviewTask);
  const homework = useFocusedHomework();

  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  // Snapshot ambient UI on open; restore on close. The tour is authored
  // against Cards view (inline create / evaluate / iterate sheets).
  useEffect(() => {
    const state = useDashboardStore.getState();
    restoreRef.current = {
      phase: state.phase,
      density: state.uiDensity,
      aiOpen: state.aiDrawerOpen,
    };
    if (state.uiDensity !== "card") setUiDensity("card");
    if (state.aiDrawerOpen) toggleAiDrawer(false);
    return () => {
      const snap = restoreRef.current;
      if (!snap) return;
      setPhase(snap.phase);
      setUiDensity(snap.density);
      toggleAiDrawer(snap.aiOpen);
    };
  }, [setPhase, setUiDensity, toggleAiDrawer]);

  // Drive phase (and evaluate task focus) whenever the active step changes.
  useEffect(() => {
    if (step.phase === undefined) return;
    setPhase(step.phase);
    if (step.phase === "evaluate" && homework) {
      initEvaluateReviewTask(homework.id);
    }
  }, [index, step.phase, setPhase, initEvaluateReviewTask, homework]);

  const finish = useCallback(() => onClose(), [onClose]);

  // Track the spotlighted element across step changes, resizes and scrolls.
  // Retries briefly so phase-driven UI has time to mount.
  useLayoutEffect(() => {
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const el = firstMatch(step.target);
      if (!el) {
        setRect(null);
        return;
      }
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      setRect(el.getBoundingClientRect());
    };
    measure();
    const timers = [60, 180, 400].map((ms) => window.setTimeout(measure, ms));
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step.target, step.phase, index]);

  useEffect(() => {
    nextRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        finish();
      } else if (e.key === "ArrowRight") {
        setIndex((i) => Math.min(i + 1, STEPS.length - 1));
      } else if (e.key === "ArrowLeft") {
        setIndex((i) => Math.max(i - 1, 0));
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [finish]);

  return (
    <div
      className="fixed inset-0 z-[130]"
      role="dialog"
      aria-modal="true"
      aria-label="CareWork tutorial"
    >
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-xl ring-1 ring-paper/80 transition-all duration-300 ease-out"
          style={{
            top: rect.top - SPOTLIGHT_PAD,
            left: rect.left - SPOTLIGHT_PAD,
            width: rect.width + SPOTLIGHT_PAD * 2,
            height: rect.height + SPOTLIGHT_PAD * 2,
            boxShadow: "0 0 0 200vmax rgba(23, 21, 19, 0.55)",
          }}
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-ink/55" />
      )}

      <div
        className="absolute flex max-h-[min(580px,calc(100vh-32px))] flex-col overflow-y-auto rounded-lg border border-rule-strong bg-paper p-5 shadow-[0_28px_60px_-20px_rgba(23,21,19,0.5)]"
        style={cardStyle(rect, step.preferSide)}
      >
        <div
          className="smallcaps"
          style={
            step.kicker.startsWith("Workflow") ||
            step.kicker.startsWith("Review") ||
            step.kicker.startsWith("Create") ||
            step.kicker.startsWith("Evaluate") ||
            step.kicker.startsWith("Iterate")
              ? { color: "#1e3a8a" }
              : undefined
          }
        >
          {step.kicker}
        </div>
        <h2 className="mt-1.5 font-serif text-[19px] font-medium leading-snug text-ink">
          {step.title}
        </h2>
        <div className="mt-2">{step.body}</div>

        <div className="mt-4 flex items-center gap-3 border-t border-rule pt-3">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Tutorial steps">
            {STEPS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Step ${i + 1}: ${s.title}`}
                onClick={() => setIndex(i)}
                className={clsx(
                  "h-1.5 rounded-full transition-all",
                  i === index ? "w-4 bg-ink" : "w-1.5 bg-rule-strong hover:bg-ink-4",
                )}
              />
            ))}
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-4 tabular-nums">
            {index + 1}/{STEPS.length}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            {!last ? (
              <button
                type="button"
                data-track-action="ui.tutorial.skip"
                onClick={finish}
                className="btn-ghost text-[11px] text-ink-3"
              >
                Skip
              </button>
            ) : null}
            {index > 0 ? (
              <button
                type="button"
                data-track-action="ui.tutorial.back"
                onClick={() => setIndex((i) => Math.max(i - 1, 0))}
                className="btn-outline text-[11.5px]"
              >
                Back
              </button>
            ) : null}
            <button
              ref={nextRef}
              type="button"
              data-track-action={last ? "ui.tutorial.finish" : "ui.tutorial.next"}
              onClick={() => (last ? finish() : setIndex((i) => i + 1))}
              className="btn-primary text-[11.5px]"
            >
              {last ? "Done" : index === 0 ? "Continue" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
