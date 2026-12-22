import type { ComposerValue } from "@/components/homework/HomeworkComposer";
import { orderedTasks, taskRefId } from "@/lib/refs";
import type {
  CreateDraftSeed,
  Homework,
  HomeworkTask,
  TaskCategory,
  TaskLoggingFormat,
  TaskStatus,
} from "@/types";

const ACTIONS_BLOCK_RE = /```carework-actions\s*([\s\S]*?)```/i;
const GENERIC_ACTIONS_FENCE_RE = /```(?:json)?\s*([\s\S]*?)```/gi;
const BARE_ACTIONS_RE =
  /\{[\s\S]*?"actions"\s*:\s*\[[\s\S]*?\]\s*\}/i;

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

export type AiAction =
  | {
      op: "add_task";
      title: string;
      category: TaskCategory;
      frequency?: string;
      learningMaterial?: string;
      detail?: string;
      explanation?: string;
      expectedLogFormat?: TaskLoggingFormat;
      reason?: string;
    }
  | {
      op: "update_task";
      ref: string;
      patch: Partial<
        Pick<
          HomeworkTask,
          | "title"
          | "category"
          | "frequency"
          | "learningMaterial"
          | "detail"
          | "explanation"
          | "expectedLogFormat"
        >
      >;
      reason?: string;
    }
  | { op: "remove_task"; ref: string; reason?: string }
  | { op: "toggle_task_status"; ref: string; status: TaskStatus; reason?: string }
  | { op: "set_task_outcome"; ref: string; outcome: string; reason?: string }
  | { op: "set_section_note"; category: TaskCategory; note: string; reason?: string }
  | {
      op: "update_packet_header";
      patch: Partial<
        Pick<Homework, "title" | "summary" | "clinicianNote" | "dueAt">
      >;
      reason?: string;
    };

function asCategory(raw: unknown): TaskCategory | null {
  const token = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return (ALLOWED_CATEGORIES as readonly string[]).includes(token)
    ? (token as TaskCategory)
    : null;
}

function asStatus(raw: unknown): TaskStatus | null {
  const token = typeof raw === "string" ? raw.trim() : "";
  if (
    token === "pending" ||
    token === "in_progress" ||
    token === "done" ||
    token === "skipped"
  ) {
    return token;
  }
  return null;
}

function asLogFormat(raw: unknown): TaskLoggingFormat | undefined {
  const token = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (
    token === "numeric" ||
    token === "likert" ||
    token === "checkbox" ||
    token === "note"
  ) {
    return token;
  }
  return undefined;
}

function parseAction(raw: unknown): AiAction | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const op = typeof row.op === "string" ? row.op.trim() : "";
  const reason = typeof row.reason === "string" ? row.reason.trim() : undefined;

  switch (op) {
    case "add_task": {
      const title = typeof row.title === "string" ? row.title.trim() : "";
      const category = asCategory(row.category);
      if (!title || !category) return null;
      return {
        op: "add_task",
        title,
        category,
        frequency:
          typeof row.frequency === "string" ? row.frequency.trim() : undefined,
        learningMaterial:
          typeof row.learningMaterial === "string"
            ? row.learningMaterial.trim()
            : undefined,
        detail: typeof row.detail === "string" ? row.detail.trim() : undefined,
        explanation:
          typeof row.explanation === "string"
            ? row.explanation.trim()
            : undefined,
        expectedLogFormat: asLogFormat(row.expectedLogFormat),
        reason,
      };
    }
    case "update_task": {
      const ref = typeof row.ref === "string" ? row.ref.trim() : "";
      const patchRaw = row.patch;
      if (!ref || !patchRaw || typeof patchRaw !== "object") return null;
      const patchObj = patchRaw as Record<string, unknown>;
      const patch: Extract<AiAction, { op: "update_task" }>["patch"] = {};
      if (typeof patchObj.title === "string") patch.title = patchObj.title.trim();
      const cat = asCategory(patchObj.category);
      if (cat) patch.category = cat;
      if (typeof patchObj.frequency === "string")
        patch.frequency = patchObj.frequency.trim();
      if (typeof patchObj.learningMaterial === "string")
        patch.learningMaterial = patchObj.learningMaterial.trim();
      if (typeof patchObj.detail === "string")
        patch.detail = patchObj.detail.trim();
      if (typeof patchObj.explanation === "string")
        patch.explanation = patchObj.explanation.trim();
      const fmt = asLogFormat(patchObj.expectedLogFormat);
      if (fmt) patch.expectedLogFormat = fmt;
      if (Object.keys(patch).length === 0) return null;
      return {
        op: "update_task",
        ref,
        patch,
        reason,
      };
    }
    case "remove_task": {
      const ref = typeof row.ref === "string" ? row.ref.trim() : "";
      if (!ref) return null;
      return { op: "remove_task", ref, reason };
    }
    case "toggle_task_status": {
      const ref = typeof row.ref === "string" ? row.ref.trim() : "";
      const status = asStatus(row.status);
      if (!ref || !status) return null;
      return { op: "toggle_task_status", ref, status, reason };
    }
    case "set_task_outcome": {
      const ref = typeof row.ref === "string" ? row.ref.trim() : "";
      const outcome = typeof row.outcome === "string" ? row.outcome : "";
      if (!ref) return null;
      return { op: "set_task_outcome", ref, outcome, reason };
    }
    case "set_section_note": {
      const category = asCategory(row.category);
      const note = typeof row.note === "string" ? row.note : "";
      if (!category) return null;
      return { op: "set_section_note", category, note, reason };
    }
    case "update_packet_header": {
      const patchRaw = row.patch;
      if (!patchRaw || typeof patchRaw !== "object") return null;
      const patchObj = patchRaw as Record<string, unknown>;
      const patch: Partial<
        Pick<Homework, "title" | "summary" | "clinicianNote" | "dueAt">
      > = {};
      if (typeof patchObj.title === "string") patch.title = patchObj.title.trim();
      if (typeof patchObj.summary === "string")
        patch.summary = patchObj.summary.trim();
      if (typeof patchObj.clinicianNote === "string")
        patch.clinicianNote = patchObj.clinicianNote.trim();
      if (typeof patchObj.dueAt === "string") patch.dueAt = patchObj.dueAt.trim();
      if (Object.keys(patch).length === 0) return null;
      return { op: "update_packet_header", patch, reason };
    }
    default:
      return null;
  }
}

function actionsFromJsonText(text: string): AiAction[] | null {
  try {
    const raw = JSON.parse(text.trim()) as Record<string, unknown>;
    const list = Array.isArray(raw.actions) ? raw.actions : [];
    const actions = list
      .map((item) => parseAction(item))
      .filter((x): x is AiAction => x !== null);
    return actions.length > 0 ? actions : null;
  } catch {
    return null;
  }
}

function actionsFromFencedMarkdown(markdown: string, re: RegExp): AiAction[] | null {
  re.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(markdown)) !== null) {
    const parsed = actionsFromJsonText(match[1]);
    if (parsed) return parsed;
  }
  return null;
}

export function extractAiActions(markdown: string): AiAction[] | null {
  const carework = markdown.match(ACTIONS_BLOCK_RE);
  if (carework) {
    const parsed = actionsFromJsonText(carework[1]);
    if (parsed) return parsed;
  }

  const fenced = actionsFromFencedMarkdown(
    markdown,
    new RegExp(GENERIC_ACTIONS_FENCE_RE.source, "gi"),
  );
  if (fenced) return fenced;

  const bare = markdown.match(BARE_ACTIONS_RE);
  if (bare) return actionsFromJsonText(bare[0]);

  return null;
}

export function stripActionsBlock(markdown: string): string {
  return markdown.replace(ACTIONS_BLOCK_RE, "").trim();
}

/** Strip [[t:T01]] / [[d:D01]] wrappers and normalize ref tokens. */
export function normalizeTaskRef(ref: string): string {
  const trimmed = ref.trim();
  const tag = trimmed.match(/\[\[(?:t|d):([^\]]+)\]\]/i);
  if (tag) return tag[1].trim().toUpperCase();
  return trimmed.toUpperCase();
}

/** Resolve T01 / D01 / title / raw id to internal task ids on assigned homework. */
export function resolveTaskId(hw: Homework, ref: string): string | null {
  const token = normalizeTaskRef(ref);
  if (!token) return null;
  const ordered = orderedTasks(hw);
  for (const t of ordered) {
    if (taskRefId(hw, t) === token) return t.id;
  }
  const indexRef = token.match(/^[DT](\d+)$/);
  if (indexRef) {
    const idx = Number.parseInt(indexRef[1], 10) - 1;
    if (idx >= 0 && idx < ordered.length) return ordered[idx].id;
  }
  const norm = (s: string) => s.trim().toLowerCase();
  const exact = ordered.find((t) => norm(t.title) === norm(token));
  if (exact) return exact.id;
  const partial = ordered.find(
    (t) =>
      norm(t.title).includes(norm(token)) || norm(token).includes(norm(t.title)),
  );
  if (partial) return partial.id;
  const direct = hw.tasks.find((t) => t.id === ref.trim());
  return direct?.id ?? null;
}

let draftIdCounter = 5000;
function nextDraftRowId(): string {
  return `draft_${++draftIdCounter}`;
}

/** Resolve D01 / T01 / title against an in-progress composer draft (0-based index). */
export function resolveDraftTaskIndex(
  tasks: Array<{ title: string }>,
  ref: string,
): number | null {
  const token = normalizeTaskRef(ref);
  if (!token) return null;

  const num = token.match(/^[DT](\d+)$/);
  if (num) {
    const idx = Number.parseInt(num[1], 10) - 1;
    if (idx >= 0 && idx < tasks.length) return idx;
  }

  const norm = (s: string) => s.trim().toLowerCase();
  const exact = tasks.findIndex((t) => norm(t.title) === norm(token));
  if (exact >= 0) return exact;

  const partial = tasks.findIndex(
    (t) => norm(t.title).includes(norm(token)) || norm(token).includes(norm(t.title)),
  );
  return partial >= 0 ? partial : null;
}

export function formatDraftRefIndex(tasks: Array<{ title: string; category: TaskCategory }>): string {
  const lines: string[] = ["Draft task index (use D01, D02… in carework-actions while editing this draft):"];
  tasks.forEach((t, i) => {
    const n = String(i + 1).padStart(2, "0");
    lines.push(`  D${n}  [${t.category}]  ${t.title || "(untitled)"}`);
  });
  return lines.join("\n");
}

export interface DraftApplyResult {
  applied: number;
  skipped: number;
}

const DRAFT_ONLY_OPS = new Set([
  "add_task",
  "update_task",
  "remove_task",
  "update_packet_header",
]);

export function applyActionsToComposer(
  composer: ComposerValue,
  actions: AiAction[],
): { composer: ComposerValue; applied: number; skipped: number } {
  let next: ComposerValue = {
    ...composer,
    tasks: composer.tasks.map((t) => ({ ...t })),
  };
  let applied = 0;
  let skipped = 0;

  for (const action of actions) {
    if (!DRAFT_ONLY_OPS.has(action.op)) {
      skipped += 1;
      continue;
    }

    switch (action.op) {
      case "add_task": {
        applied += 1;
        next = {
          ...next,
          tasks: [
            ...next.tasks,
            {
              id: nextDraftRowId(),
              title: action.title,
              category: action.category,
              frequency: action.frequency,
              learningMaterial: action.learningMaterial,
              detail: action.detail,
              explanation: action.explanation,
              expectedLogFormat: action.expectedLogFormat,
            },
          ],
        };
        break;
      }
      case "update_task": {
        const idx = resolveDraftTaskIndex(next.tasks, action.ref);
        if (idx === null) {
          skipped += 1;
          break;
        }
        applied += 1;
        next = {
          ...next,
          tasks: next.tasks.map((t, i) =>
            i === idx ? { ...t, ...action.patch } : t,
          ),
        };
        break;
      }
      case "remove_task": {
        const idx = resolveDraftTaskIndex(next.tasks, action.ref);
        if (idx === null) {
          skipped += 1;
          break;
        }
        applied += 1;
        next = {
          ...next,
          tasks: next.tasks.filter((_, i) => i !== idx),
        };
        break;
      }
      case "update_packet_header": {
        applied += 1;
        next = { ...next, ...action.patch };
        break;
      }
      default:
        skipped += 1;
    }
  }

  return { composer: next, applied, skipped };
}

export function composerToCreateDraftSeed(composer: ComposerValue): CreateDraftSeed {
  return {
    title: composer.title,
    summary: composer.summary,
    clinicianNote: composer.clinicianNote,
    dueAt: composer.dueAt,
    tasks: composer.tasks.map((t) => ({
      title: t.title,
      category: t.category,
      frequency: t.frequency,
      learningMaterial: t.learningMaterial,
      detail: t.detail,
      explanation: t.explanation,
      expectedLogFormat: t.expectedLogFormat,
    })),
  };
}

/** Map D-refs to T-refs on an assigned homework so draft-indexed actions can apply. */
export function normalizeActionsForHomework(
  hw: Homework,
  actions: AiAction[],
): AiAction[] {
  const ordered = orderedTasks(hw);
  return actions.map((action) => {
    if (!("ref" in action) || !action.ref) return action;
    const token = normalizeTaskRef(action.ref);
    const dMatch = token.match(/^D(\d+)$/);
    if (!dMatch) return action;
    const idx = Number.parseInt(dMatch[1], 10) - 1;
    if (idx < 0 || idx >= ordered.length) return action;
    return { ...action, ref: taskRefId(hw, ordered[idx]) };
  });
}

export interface ApplyAiActionsResult {
  snapshot: { homeworkId: string; homework: Homework };
  applied: number;
  skipped: number;
}

export function taskTitleForRef(hw: Homework, ref: string): string {
  const id = resolveTaskId(hw, ref);
  if (!id) return ref;
  const task = hw.tasks.find((t) => t.id === id);
  return task?.title?.trim() || ref;
}

export function draftTaskTitleForRef(
  tasks: Array<{ title: string }>,
  ref: string,
): string {
  const idx = resolveDraftTaskIndex(tasks, ref);
  if (idx === null) return ref;
  return tasks[idx]?.title?.trim() || ref;
}

export const ACTIONS_CONTRACT = `When the clinician asks you to change the CURRENT homework on screen (add/edit/remove tasks, set clinician notes on tasks, toggle task status, edit section notes, or update packet title/summary/due date), include your reasoning in markdown AND append exactly one fenced block:

\`\`\`carework-actions
{
  "actions": [
    { "op": "add_task", "title": "30-min walk", "category": "exercise", "frequency": "daily", "expectedLogFormat": "checkbox" },
    { "op": "remove_task", "ref": "T03", "reason": "duplicated by [[t:T01]]" },
    { "op": "update_task", "ref": "T02", "patch": { "title": "Log morning BP", "detail": "Before breakfast", "frequency": "daily" } },
    { "op": "toggle_task_status", "ref": "T01", "status": "done" },
    { "op": "set_task_outcome", "ref": "T05", "outcome": "Watched and discussed with patient." },
    { "op": "set_section_note", "category": "lab", "note": "Re-check fasting glucose in 2 weeks." },
    { "op": "update_packet_header", "patch": { "title": "Sleep hygiene trial", "summary": "Focus on sleep between visits." } }
  ]
}
\`\`\`

Rules:
- When a **DRAFT NEXT HOMEWORK** section is present in context, the clinician is editing that in-progress draft — use **D01, D02…** refs from the draft index (not T refs).
- When no draft section is present, use task refs **T01, T02…** from the Reference index for the active homework (not internal ids).
- Use *actions* for incremental edits to the homework or draft on screen.
- Use the \`carework-proposal\` block only when generating a whole new/refined/pivoted/reverted homework packet to open in the composer — NOT for small edits to homework already assigned on screen (use \`carework-actions\` for those).
- Valid categories: medication, lab, imaging, exercise, lifestyle, self_report, education, follow_up.
- Valid statuses: pending, in_progress, done, skipped.
- You may include an optional "reason" string on any action for the clinician preview.`;
