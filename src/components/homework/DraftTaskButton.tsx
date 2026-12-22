import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { buildSystemPrompt } from "@/lib/ai";
import { useAiAssist } from "@/lib/useAiAssist";
import { categoryMeta } from "@/lib/categories";
import {
  useDashboardStore,
  useFocusedHomework,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import type { DraftTask } from "@/components/homework/HomeworkComposer";
import type { TaskCategory, TaskLoggingFormat } from "@/types";

interface DraftTaskButtonProps {
  task: DraftTask;
  onApply: (patch: Partial<DraftTask>) => void;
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

interface ParsedTaskDraft {
  title: string;
  category: TaskCategory | null;
  expectedLogFormat?: TaskLoggingFormat;
  frequency: string;
  learningMaterial: string;
  detail: string;
  explanation: string;
}

function fallbackFrequency(title: string, detail: string): string {
  const text = `${title} ${detail}`.toLowerCase();
  if (/\b(3x\/day|three times daily|tid)\b/.test(text)) return "three times daily";
  if (/\b(2x\/day|twice daily|bid|twice)\b/.test(text)) return "twice daily";
  if (/\b(2x\/week|twice weekly|twice a week)\b/.test(text)) return "twice weekly";
  if (/\b(weekly|once a week|1x\/week)\b/.test(text)) return "weekly";
  if (/\b(once|one-time|one time)\b/.test(text)) return "once";
  return "daily";
}

function fallbackLearningMaterial(category: TaskCategory | null, title: string): string {
  if (category !== "education") return "Not applicable";
  const q = encodeURIComponent(`${title || "condition"} patient education`);
  return `MedlinePlus resource search: https://medlineplus.gov/search/?query=${q}`;
}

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

function parseTaskDraft(raw: string): ParsedTaskDraft | null {
  const json = extractFirstJsonObject(raw);
  if (!json || typeof json !== "object") return null;
  const obj = json as Record<string, unknown>;
  const title = asString(obj.title);
  const rawCat = asString(obj.category).toLowerCase();
  const category = (ALLOWED_CATEGORIES as readonly string[]).includes(rawCat)
    ? (rawCat as TaskCategory)
    : null;
  const rawFormat = asString(obj.expectedLogFormat).toLowerCase();
  const expectedLogFormat: TaskLoggingFormat | undefined =
    rawFormat === "numeric" ||
    rawFormat === "likert" ||
    rawFormat === "checkbox" ||
    rawFormat === "note"
      ? rawFormat
      : undefined;
  const frequency = asString(obj.frequency);
  const learningMaterial = asString(obj.learningMaterial);
  const detail = asString(obj.detail);
  const explanation =
    asString(obj.explanation) || asString(obj.rationale) || asString(obj.why);
  if (
    !title &&
    !detail &&
    !category &&
    !expectedLogFormat &&
    !frequency &&
    !learningMaterial &&
    !explanation
  ) {
    return null;
  }
  return {
    title,
    category,
    expectedLogFormat,
    frequency: frequency || fallbackFrequency(title, detail),
    learningMaterial: learningMaterial || fallbackLearningMaterial(category, title),
    detail,
    explanation,
  };
}

const POPOVER_WIDTH = 320;
const POPOVER_GAP = 6;
const VIEWPORT_MARGIN = 12;

interface PopoverPosition {
  top: number;
  left: number;
}

export function DraftTaskButton({ task, onApply }: DraftTaskButtonProps) {
  const chips = useDashboardStore((s) => s.chips);
  const phase = useDashboardStore((s) => s.phase);
  const patient = useSelectedPatient();
  const homework = useFocusedHomework();
  const { run, pending, value, error, retry, discard } = useAiAssist();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<PopoverPosition | null>(null);

  const draft = parseTaskDraft(value);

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
    const estHeight = popoverRef.current?.offsetHeight ?? 240;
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

  const currentCategoryLabel = categoryMeta(task.category).label;

  const start = useCallback(() => {
    setOpen(true);
    const draftHint = task.title.trim()
      ? `The clinician's current draft for this task is: "${task.title.trim()}"${
          task.detail ? ` (detail: "${task.detail.trim()}")` : ""
        }. Improve on it or replace it entirely if you can do better.`
      : `The clinician is starting a new ${currentCategoryLabel.toLowerCase()} task.`;
    const system =
      buildSystemPrompt({ chips, patient, homework, phase }) +
      `\n\nYou are drafting a single homework task for the patient described above. ${draftHint} Output STRICT JSON ONLY — no prose, no commentary, no markdown code fences. The JSON must match this shape exactly:
{
  "title": "string, imperative voice, < 10 words, no quotes, no trailing punctuation",
  "category": "one of: medication | lab | imaging | exercise | lifestyle | self_report | education | follow_up",
  "expectedLogFormat": "numeric | likert | checkbox | note",
  "frequency": "string, e.g. daily | weekly | daily after breakfast | once | twice daily",
  "learningMaterial": "string, for education tasks include specific valid source/title + direct URL; for non-education use 'Not applicable'",
  "detail": "string, 1 short patient-facing sentence (<=18 words) describing dose, schedule, target, location, or instruction",
  "explanation": "string, 1-2 short patient-facing sentences in second person ('you ...') explaining WHY this task matters for the patient"
}
Build in this order: (1) pick task title + category, (2) derive expectedLogFormat + frequency + detail + explanation, (3) fill learningMaterial for education tasks.
For learningMaterial: automatically provide a trusted online source (MedlinePlus/CDC/NIH/AHA/ADA/NHS/etc) with direct URL. If uncertain about a specific page, return a trusted search URL (never invent fake pages). Ensure frequency and learningMaterial are non-empty. Do not use [[t:...]] or [[s:...]] tags. Output the JSON object and nothing else.`;
    void run({ system, user: "Draft this task now." });
  }, [run, chips, patient, homework, phase, task, currentCategoryLabel]);

  const close = () => {
    discard();
    setOpen(false);
  };

  const apply = () => {
    if (!draft) return;
    const patch: Partial<DraftTask> = {};
    if (draft.title) patch.title = draft.title;
    if (draft.category) patch.category = draft.category;
    if (draft.expectedLogFormat) patch.expectedLogFormat = draft.expectedLogFormat;
    if (draft.frequency) patch.frequency = draft.frequency;
    if (draft.learningMaterial) patch.learningMaterial = draft.learningMaterial;
    if (draft.detail) patch.detail = draft.detail;
    if (draft.explanation) patch.explanation = draft.explanation;
    if (Object.keys(patch).length === 0) return;
    onApply(patch);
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
      className="z-[60] rounded-xl border border-rule bg-paper p-3 shadow-[0_18px_36px_-18px_rgba(23,21,19,0.35)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-rule pb-1.5">
        <span className="inline-flex items-center gap-1.5 smallcaps-ink text-[#8a3b2b]">
          <Icon name="ai" size={12} />
          AI task draft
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

      <div className="mt-2 max-h-[240px] overflow-y-auto pr-1">
        {error ? (
          <p className="font-serif italic text-[13px] text-ink-3">{error}</p>
        ) : draft ? (
          <TaskDraftPreview draft={draft} />
        ) : pending ? (
          <p className="font-serif italic text-[13px] text-ink-3">
            Drafting task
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
    <span className="relative inline-flex" data-no-ai-send>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else start();
        }}
        title="AI: draft this task — title, category, and detail"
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
        Draft entire task with AI
      </button>

      {popover ? createPortal(popover, document.body) : null}
    </span>
  );
}

function TaskDraftPreview({ draft }: { draft: ParsedTaskDraft }) {
  return (
    <div className="space-y-2.5 font-serif text-[13px] leading-snug text-ink-2">
      {draft.title ? (
        <div>
          <div className="smallcaps text-ink-3">Title</div>
          <div className="text-ink">{draft.title}</div>
        </div>
      ) : null}
      {draft.category ? (
        <div>
          <div className="smallcaps text-ink-3">Category</div>
          <div className="inline-flex items-center gap-1.5">
            <CategoryGlyph category={draft.category} size={14} />
            <span className="text-ink">{categoryMeta(draft.category).label}</span>
          </div>
        </div>
      ) : null}
      {draft.detail ? (
        <div>
          <div className="smallcaps text-ink-3">Detail</div>
          <p className="italic">{draft.detail}</p>
        </div>
      ) : null}
      {draft.frequency ? (
        <div>
          <div className="smallcaps text-ink-3">Frequency</div>
          <p>{draft.frequency}</p>
        </div>
      ) : null}
      {draft.expectedLogFormat ? (
        <div>
          <div className="smallcaps text-ink-3">Expected log format</div>
          <p>{draft.expectedLogFormat}</p>
        </div>
      ) : null}
      {draft.learningMaterial ? (
        <div>
          <div className="smallcaps text-ink-3">Learning material</div>
          <p>{draft.learningMaterial}</p>
        </div>
      ) : null}
      {draft.explanation ? (
        <div>
          <div className="smallcaps text-ink-3">Why this task</div>
          <p>{draft.explanation}</p>
        </div>
      ) : null}
    </div>
  );
}
