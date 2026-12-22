import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { buildSystemPrompt } from "@/lib/ai";
import { useAiAssist } from "@/lib/useAiAssist";
import {
  useDashboardStore,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import type { Homework, TaskCategory } from "@/types";
import type {
  ComposerValue,
  DraftTask,
} from "@/components/homework/HomeworkComposer";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { categoryMeta } from "@/lib/categories";
import { buildActionContext, logUserAction } from "@/lib/userActionLog";

interface RefineHomeworkAiButtonProps {
  current: Homework;
  iterationNote: string;
  defaultDueAt: string;
  onApply: (next: ComposerValue) => void;
}

const ALLOWED_CATEGORIES: TaskCategory[] = [
  "medication",
  "lab",
  "imaging",
  "exercise",
  "lifestyle",
  "self_report",
  "education",
  "follow_up",
];

interface ParsedRefinement {
  title: string;
  summary: string;
  clinicianNote: string;
  dueAt: string;
  tasks: DraftTask[];
}

// Best-effort JSON extraction — mirrors DraftPacketButton's parser so the model
// can wrap output in ```json fences or sprinkle stray prose without breaking
// the apply step.
function extractFirstJsonObject(raw: string): unknown | null {
  if (!raw) return null;
  const cleaned = raw.replace(/```json\s*|```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    /* keep going */
  }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      /* keep going */
    }
  }
  return null;
}

function asString(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function parseRefinement(raw: string): ParsedRefinement | null {
  const json = extractFirstJsonObject(raw);
  if (!json || typeof json !== "object") return null;
  const obj = json as Record<string, unknown>;
  const title = asString(obj.title);
  const summary = asString(obj.summary);
  const clinicianNote =
    asString(obj.clinicianNote) || asString(obj.rationale) || asString(obj.why);
  const dueAt = asString(obj.dueAt);
  const rawTasks = Array.isArray(obj.tasks) ? obj.tasks : [];
  const tasks: DraftTask[] = rawTasks
    .slice(0, 12)
    .map((t, i): DraftTask | null => {
      if (!t || typeof t !== "object") return null;
      const taskObj = t as Record<string, unknown>;
      const taskTitle = asString(taskObj.title);
      if (!taskTitle) return null;
      const rawCat = asString(taskObj.category).toLowerCase();
      const category = (ALLOWED_CATEGORIES as readonly string[]).includes(rawCat)
        ? (rawCat as TaskCategory)
        : "self_report";
      const detail = asString(taskObj.detail) || undefined;
      const explanation =
        asString(taskObj.explanation) ||
        asString(taskObj.rationale) ||
        asString(taskObj.why) ||
        undefined;
      return {
        id: `ai_refine_${Date.now()}_${i + 1}`,
        title: taskTitle,
        category,
        detail,
        explanation,
      };
    })
    .filter((x): x is DraftTask => x !== null);

  if (!title && !summary && tasks.length === 0) return null;
  return { title, summary, clinicianNote, dueAt, tasks };
}

const POPOVER_WIDTH = 360;
const POPOVER_GAP = 6;
const VIEWPORT_MARGIN = 12;

interface PopoverPosition {
  top: number;
  left: number;
}

function buildPreviousHomeworkBlock(current: Homework): string {
  // Compact, line-oriented dump of the current homework so the model has every
  // field it needs to decide what to keep, adjust, or replace.
  const lines: string[] = [];
  lines.push(`Title: ${current.title}`);
  if (current.summary) lines.push(`Summary: ${current.summary}`);
  if (current.clinicianNote) lines.push(`Clinician note: ${current.clinicianNote}`);
  lines.push(`Due date: ${current.dueAt}`);
  if (current.tasks.length > 0) {
    lines.push("Tasks:");
    for (const t of current.tasks) {
      const label = categoryMeta(t.category).label;
      lines.push(`  - [${label}] ${t.title}`);
      if (t.detail) lines.push(`      detail: ${t.detail}`);
      if (t.explanation) lines.push(`      why this task: ${t.explanation}`);
      if (t.outcome) lines.push(`      outcome captured: ${t.outcome}`);
    }
  }
  return lines.join("\n");
}

export function RefineHomeworkAiButton({
  current,
  iterationNote,
  defaultDueAt,
  onApply,
}: RefineHomeworkAiButtonProps) {
  const chips = useDashboardStore((s) => s.chips);
  const phase = useDashboardStore((s) => s.phase);
  const patient = useSelectedPatient();
  const { run, pending, value, error, retry, discard } = useAiAssist();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<PopoverPosition | null>(null);

  const draft = parseRefinement(value);

  const computePosition = useCallback((): PopoverPosition | null => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = rect.right - POPOVER_WIDTH;
    if (left < VIEWPORT_MARGIN) left = VIEWPORT_MARGIN;
    if (left + POPOVER_WIDTH > vw - VIEWPORT_MARGIN) {
      left = vw - POPOVER_WIDTH - VIEWPORT_MARGIN;
    }
    let top = rect.bottom + POPOVER_GAP;
    const estHeight = popoverRef.current?.offsetHeight ?? 320;
    if (top + estHeight > vh - VIEWPORT_MARGIN) {
      top = Math.max(VIEWPORT_MARGIN, rect.top - estHeight - POPOVER_GAP);
    }
    return { top, left };
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    setPos(computePosition());
  }, [open, computePosition]);

  useEffect(() => {
    if (!open) return;
    const update = () => setPos(computePosition());
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, computePosition]);

  const start = useCallback(() => {
    setOpen(true);
    const previousBlock = buildPreviousHomeworkBlock(current);
    const note = iterationNote.trim();
    const system =
      buildSystemPrompt({ chips, patient, homework: current, phase }) +
      `\n\nYou are REFINING the homework below for the same patient — keep what is working, change what is not, and incorporate the clinician's iteration reason. The refined plan should still feel continuous with the current homework (similar tone, overlapping tasks where appropriate) and should explicitly address what evaluation revealed.

CURRENT HOMEWORK:
${previousBlock}

CLINICIAN'S ITERATION REASON:
${note || "(none provided — infer from the captured outcomes and evaluation summary above)"}

Output STRICT JSON ONLY — no prose, no commentary, no markdown code fences. The JSON must match this shape exactly:
{
  "title": "string, <= 7 words, no quotes, no trailing punctuation",
  "summary": "string, 1-2 short clinical sentences describing what the patient is trying to accomplish next",
  "clinicianNote": "string, 1-2 short patient-facing sentences in second person ('you ...') explaining why this refinement matters",
  "dueAt": "YYYY-MM-DD ISO date string for when the next homework is due — pick a sensible cadence (usually 2-4 weeks from today, anchored to the previous due date '${defaultDueAt}')",
  "tasks": [
    {
      "title": "string, imperative voice, < 10 words — reuse the current task's title verbatim when keeping it, otherwise rewrite cleanly",
      "category": "one of: medication | lab | imaging | exercise | lifestyle | self_report | education | follow_up",
      "detail": "optional string: dose, schedule, target, or instruction; update when the plan changes",
      "explanation": "string, 1-2 short patient-facing sentences in second person ('you ...') explaining WHY this task matters for the patient"
    }
  ]
}
Aim for 4-7 tasks total. Carry forward unchanged tasks with their exact title, drop tasks the evaluation suggests are not helping, adjust details for tasks that need a tweak, and add 0-2 new tasks only when the evaluation clearly justifies them. Do not use [[t:...]] or [[s:...]] tags. Output the JSON object and nothing else.`;
    void run({ system, user: "Draft the refined homework now." });
  }, [run, chips, patient, current, phase, iterationNote, defaultDueAt]);

  const close = () => {
    discard();
    setOpen(false);
  };

  const apply = () => {
    if (!draft) return;
    const tasks =
      draft.tasks.length > 0
        ? draft.tasks
        : [{ id: "1", title: "", category: "medication" as const }];
    logUserAction(
      "ai.iterate.refine_apply",
      {
        homeworkId: current.id,
        taskCount: tasks.length,
        title: draft.title || current.title,
      },
      buildActionContext(useDashboardStore.getState()),
    );
    onApply({
      title: draft.title || current.title,
      summary: draft.summary || current.summary,
      clinicianNote: draft.clinicianNote,
      dueAt: draft.dueAt || defaultDueAt,
      tasks,
    });
    setOpen(false);
  };

  const popover = open ? (
    <div
      ref={popoverRef}
      role="dialog"
      data-no-ai-send
      style={{
        position: "fixed",
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        width: POPOVER_WIDTH,
        visibility: pos ? "visible" : "hidden",
      }}
      className="z-[60] rounded-xl border border-rule bg-paper p-3 shadow-[0_22px_42px_-18px_rgba(23,21,19,0.35)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-rule pb-1.5">
        <span className="inline-flex items-center gap-1.5 smallcaps-ink text-[#8a3b2b]">
          <Icon name="ai" size={12} />
          AI refined homework
        </span>
        <button
          type="button"
          onClick={close}
          className="text-ink-3 hover:text-ink"
          title="Close"
        >
          <Icon name="x" size={11} />
        </button>
      </div>

      <div className="mt-2 max-h-[280px] overflow-y-auto pr-1">
        {error ? (
          <p className="font-serif italic text-[13px] text-ink-3">{error}</p>
        ) : draft ? (
          <RefinementPreview draft={draft} />
        ) : pending ? (
          <p className="font-serif italic text-[13px] text-ink-3">
            Drafting refinement
            <span className="care-caret ml-1" />
          </p>
        ) : value ? (
          <pre className="whitespace-pre-wrap break-all font-mono text-[11px] text-ink-3">
            {value}
          </pre>
        ) : (
          <p className="font-serif italic text-[13px] text-ink-3">Empty.</p>
        )}
      </div>

      <div className="mt-2 flex items-center justify-end gap-1 border-t border-rule pt-2">
        <button
          type="button"
          onClick={() => retry()}
          disabled={pending}
          className="btn-ghost text-[11px]"
        >
          Retry
        </button>
        <button
          type="button"
          data-track-action="ai.iterate.refine_apply"
          onClick={apply}
          disabled={pending || !draft}
          className="btn-accent text-[11px]"
        >
          Apply refinement
        </button>
      </div>
    </div>
  ) : null;

  return (
    <span className="relative inline-flex" data-no-ai-send data-tour="ai-refine">
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else start();
        }}
        title="AI: draft a refined homework based on the current outcomes and your iteration reason"
        aria-expanded={open}
        className={clsx(
          "inline-flex items-center gap-1.5 rounded-full border border-[#c08b78]/55 bg-[#f7e6dc] px-3 py-1.5",
          "font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#7a3220] leading-none shrink-0",
          "shadow-[0_2px_0_rgba(192,139,120,0.18)] transition",
          "hover:bg-[#fadccc] hover:shadow-[0_3px_0_rgba(192,139,120,0.25)]",
          "active:translate-y-px active:shadow-none",
          open && "ring-1 ring-[#8a3b2b]/40",
        )}
      >
        <Icon name="ai" size={13} className={clsx(pending && "animate-pulse")} />
        Refine with AI
      </button>

      {popover ? createPortal(popover, document.body) : null}
    </span>
  );
}

function RefinementPreview({ draft }: { draft: ParsedRefinement }) {
  return (
    <div className="space-y-2.5 font-serif text-[13px] leading-snug text-ink-2">
      {draft.title ? (
        <div>
          <div className="smallcaps text-ink-3">Title</div>
          <div className="text-ink">{draft.title}</div>
        </div>
      ) : null}
      {draft.summary ? (
        <div>
          <div className="smallcaps text-ink-3">Summary</div>
          <p>{draft.summary}</p>
        </div>
      ) : null}
      {draft.clinicianNote ? (
        <div>
          <div className="smallcaps text-ink-3">Why this refinement</div>
          <p className="italic">{draft.clinicianNote}</p>
        </div>
      ) : null}
      {draft.dueAt ? (
        <div>
          <div className="smallcaps text-ink-3">Due</div>
          <div className="text-ink">{draft.dueAt}</div>
        </div>
      ) : null}
      {draft.tasks.length > 0 ? (
        <div>
          <div className="smallcaps text-ink-3">
            Tasks ({draft.tasks.length})
          </div>
          <ul className="mt-1 space-y-1">
            {draft.tasks.map((t) => (
              <li
                key={t.id}
                className="flex items-start gap-2 border-b border-rule pb-1 last:border-b-0"
              >
                <span className="mt-0.5 shrink-0">
                  <CategoryGlyph category={t.category} size={14} />
                </span>
                <div className="min-w-0">
                  <div className="text-ink">{t.title}</div>
                  {t.detail ? (
                    <div className="font-serif italic text-[12px] text-ink-3">
                      {t.detail}
                    </div>
                  ) : null}
                  {t.explanation ? (
                    <div className="font-serif text-[12px] text-ink-2">
                      Why: {t.explanation}
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
