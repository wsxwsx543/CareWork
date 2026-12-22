import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { buildSystemPrompt } from "@/lib/ai";
import { useAiAssist } from "@/lib/useAiAssist";
import {
  useDashboardStore,
  useFocusedHomework,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import { inferExpectedLogFormat } from "@/lib/taskLogging";
import type { TaskCategory } from "@/types";
import type { ComposerValue, DraftTask } from "@/components/homework/HomeworkComposer";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { buildActionContext, logUserAction } from "@/lib/userActionLog";

interface DraftPacketButtonProps {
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

interface ParsedDraft {
  title: string;
  summary: string;
  clinicianNote: string;
  tasks: DraftTask[];
}

// Best-effort JSON extraction. The model may wrap in ```json fences or emit
// stray prose around the object; we accept both.
function extractFirstJsonObject(raw: string): unknown | null {
  if (!raw) return null;
  const cleaned = raw.replace(/```json\s*|```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // continue
  }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      // continue
    }
  }
  return null;
}

function asString(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function normalizeExpectedLogFormat(v: unknown): DraftTask["expectedLogFormat"] {
  const token = asString(v).toLowerCase();
  if (token === "numeric" || token === "likert" || token === "checkbox" || token === "note") {
    return token;
  }
  return undefined;
}

function fallbackFrequency(title: string, detail?: string): string {
  const text = `${title} ${detail ?? ""}`.toLowerCase();
  if (/\b(3x\/day|three times daily|tid)\b/.test(text)) return "three times daily";
  if (/\b(2x\/day|twice daily|bid|twice)\b/.test(text)) return "twice daily";
  if (/\b(2x\/week|twice weekly|twice a week)\b/.test(text)) return "twice weekly";
  if (/\b(weekly|once a week|1x\/week)\b/.test(text)) return "weekly";
  if (/\b(once|one-time|one time)\b/.test(text)) return "once";
  return "daily";
}

function fallbackLearningMaterial(category: TaskCategory, title: string): string {
  if (category !== "education") return "Not applicable";
  const q = encodeURIComponent(`${title} patient education`);
  return `MedlinePlus resource search: https://medlineplus.gov/search/?query=${q}`;
}

function parseDraft(raw: string): ParsedDraft | null {
  const json = extractFirstJsonObject(raw);
  if (!json || typeof json !== "object") return null;
  const obj = json as Record<string, unknown>;
  const title = asString(obj.title);
  const summary = asString(obj.summary);
  const clinicianNote =
    asString(obj.clinicianNote) || asString(obj.rationale) || asString(obj.why);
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
      const expectedLogFormat =
        normalizeExpectedLogFormat(taskObj.expectedLogFormat) ??
        inferExpectedLogFormat({ title: taskTitle, detail });
      const frequency = asString(taskObj.frequency) || fallbackFrequency(taskTitle, detail);
      const learningMaterial =
        asString(taskObj.learningMaterial) ||
        fallbackLearningMaterial(category, taskTitle);
      const explanation =
        asString(taskObj.explanation) ||
        asString(taskObj.rationale) ||
        asString(taskObj.why) ||
        undefined;
      return {
        id: `ai_draft_${Date.now()}_${i + 1}`,
        title: taskTitle,
        category,
        expectedLogFormat,
        frequency,
        learningMaterial,
        detail,
        explanation,
      };
    })
    .filter((x): x is DraftTask => x !== null);

  if (!title && !summary && tasks.length === 0) return null;
  return { title, summary, clinicianNote, tasks };
}

const POPOVER_WIDTH = 360;
const POPOVER_GAP = 6;
const VIEWPORT_MARGIN = 12;

interface PopoverPosition {
  top: number;
  left: number;
}

export function DraftPacketButton({
  defaultDueAt,
  onApply,
}: DraftPacketButtonProps) {
  const chips = useDashboardStore((s) => s.chips);
  const phase = useDashboardStore((s) => s.phase);
  const patient = useSelectedPatient();
  const homework = useFocusedHomework();
  const { run, pending, value, error, retry, discard } = useAiAssist();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<PopoverPosition | null>(null);

  const draft = parseDraft(value);

  // Compute a viewport-clamped position for the portal-rendered popover.
  // - vertically pinned just below the button (with a small gap)
  // - horizontally anchored to the button's right edge so the popover trails
  //   to the LEFT of the button (matches the visual idiom of other AI
  //   popovers), but clamped so it can never cross the left/right viewport
  //   edges. This is what fixes the "left side hidden" bug — when the button
  //   wraps to its own line and sits at the left of the composer, clamping
  //   pushes the popover back inside the viewport instead of letting its
  //   left edge land at a negative x.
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
    // If we'd extend off the bottom, flip above the button.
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

  // Keep the popover anchored as the user scrolls the page or resizes — the
  // composer column scrolls vertically, and we want the popover to track
  // its button rather than float untethered.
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
    const system =
      buildSystemPrompt({ chips, patient, homework, phase }) +
      `\n\nYou are drafting a complete homework for the patient described above. Output STRICT JSON ONLY — no prose, no commentary, no markdown code fences. The JSON must match this shape exactly:
{
  "title": "string, <= 7 words, no quotes, no trailing punctuation",
  "summary": "string, 1-2 short clinical sentences describing what the patient is trying to accomplish",
  "clinicianNote": "string, 1-2 short patient-facing sentences in second person ('you ...') explaining why this homework matters",
  "tasks": [
    {
      "title": "string, imperative voice, < 10 words",
      "category": "one of: medication | lab | imaging | exercise | lifestyle | self_report | education | follow_up",
      "expectedLogFormat": "numeric | likert | checkbox | note",
      "frequency": "string, e.g. daily | weekly | daily after breakfast | once | twice daily",
      "learningMaterial": "string, for education tasks include source + URL; for non-education use 'Not applicable'",
      "detail": "optional string: dose, schedule, target, or instruction",
      "explanation": "string, 1-2 short patient-facing sentences in second person ('you ...') explaining WHY this task matters for the patient"
    }
  ]
}
Generate 4-7 tasks spanning at least 3 different categories appropriate for the patient's primary condition.
Build each task in this order: (1) title+category, (2) expectedLogFormat+frequency+detail+explanation, (3) learningMaterial.
For education tasks, automatically choose a trusted online source and include URL (MedlinePlus/CDC/NIH/AHA/ADA/NHS/etc). If uncertain, provide a trusted search URL (never fake links).
Ensure expectedLogFormat, frequency, and learningMaterial are non-empty for every task. Do not use [[t:...]] or [[s:...]] tags. Output the JSON object and nothing else.`;
    void run({ system, user: "Draft the full homework now." });
  }, [run, chips, patient, homework, phase]);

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
      "ai.iterate.pivot_apply",
      {
        taskCount: tasks.length,
        title: draft.title,
      },
      buildActionContext(useDashboardStore.getState()),
    );
    onApply({
      title: draft.title,
      summary: draft.summary,
      clinicianNote: draft.clinicianNote,
      dueAt: defaultDueAt,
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
          AI homework draft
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
          <DraftPreview draft={draft} />
        ) : pending ? (
          <p className="font-serif italic text-[13px] text-ink-3">
            Drafting full homework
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
          data-track-action="ai.iterate.pivot_apply"
          onClick={apply}
          disabled={pending || !draft}
          className="btn-accent text-[11px]"
        >
          Replace fields
        </button>
      </div>
    </div>
  ) : null;

  return (
    <span className="relative inline-flex" data-no-ai-send data-tour="ai-draft-packet">
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else start();
        }}
        title="AI: draft the entire homework — title, summary, rationale, and tasks"
        aria-expanded={open}
        className={clsx(
          // Same clay-tinted look as .btn-ai but a bit larger and with a
          // glow so it reads as the primary "do everything" call to action.
          "inline-flex items-center gap-1.5 rounded-full border border-[#c08b78]/55 bg-[#f7e6dc] px-3 py-1.5",
          "font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#7a3220] leading-none shrink-0",
          "shadow-[0_2px_0_rgba(192,139,120,0.18)] transition",
          "hover:bg-[#fadccc] hover:shadow-[0_3px_0_rgba(192,139,120,0.25)]",
          "active:translate-y-px active:shadow-none",
          open && "ring-1 ring-[#8a3b2b]/40",
        )}
      >
        <Icon name="ai" size={13} className={clsx(pending && "animate-pulse")} />
        Draft entire homework with AI
      </button>

      {popover ? createPortal(popover, document.body) : null}
    </span>
  );
}

function DraftPreview({ draft }: { draft: ParsedDraft }) {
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
          <div className="smallcaps text-ink-3">Why this homework</div>
          <p className="italic">{draft.clinicianNote}</p>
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
                  {t.frequency ? (
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                      Frequency: {t.frequency}
                    </div>
                  ) : null}
                  {t.expectedLogFormat ? (
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                      Format: {t.expectedLogFormat}
                    </div>
                  ) : null}
                  {t.learningMaterial ? (
                    <div className="font-serif text-[12px] text-ink-2">
                      Learn: {t.learningMaterial}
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
