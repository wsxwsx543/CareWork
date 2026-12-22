import { buildSystemPrompt, streamChat } from "@/lib/ai";
import { categoryMeta, sectionOrder } from "@/lib/categories";
import { formatRefIndex } from "@/lib/refs";
import type {
  Homework,
  Patient,
  TaskCategory,
} from "@/types";

/* -------------------------------------------------------------------------- */
/* Public contracts                                                           */
/* -------------------------------------------------------------------------- */

export type IterationMode = "refine" | "pivot" | "revert";

export type TaskChangeVerb = "keep" | "adjust" | "drop" | "add";

export interface IterationTaskChange {
  /** taskId is the existing task id when verb is keep/adjust/drop. Omitted for add. */
  taskId?: string;
  verb: TaskChangeVerb;
  /** Required for verb === "add". */
  title?: string;
  /** Required for verb === "add". */
  category?: TaskCategory;
  /** Optional one-clause note explaining the change. */
  note?: string;
}

export interface IterationSuggestion {
  recommendedMode: IterationMode;
  rationale: string;
  taskChanges: IterationTaskChange[];
  /** ISO timestamp of when the suggestion was issued. */
  issuedAt: string;
}

/* -------------------------------------------------------------------------- */
/* JSON extraction                                                            */
/* -------------------------------------------------------------------------- */

const FENCE_RE = /```(?:json)?\s*([\s\S]*?)```/i;

function extractJsonBlock(raw: string): unknown | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const fenced = trimmed.match(FENCE_RE);
  const body = fenced ? fenced[1].trim() : trimmed;
  const start = body.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < body.length; i++) {
    const ch = body[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const json = body.slice(start, i + 1);
        try {
          return JSON.parse(json);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

/* -------------------------------------------------------------------------- */
/* Prompt builders                                                            */
/* -------------------------------------------------------------------------- */

function packetContext(homework: Homework, patient: Patient | undefined): string {
  return buildSystemPrompt({
    chips: [
      { id: "patient", label: "Patient", enabled: true },
      { id: "homework", label: "Homework", enabled: true },
      { id: "ehr", label: "EHR", enabled: false },
      { id: "labs", label: "Labs", enabled: false },
      { id: "meds", label: "Meds", enabled: false },
    ],
    patient,
    homework,
    phase: "iterate",
  });
}

function validCategoriesLine(): string {
  return `Valid category ids: ${sectionOrder.join(", ")}.`;
}

function taskIdsLine(homework: Homework): string {
  const lines = homework.tasks.map((t) => {
    const cat = categoryMeta(t.category).label;
    const outcome = t.outcome ? ` outcome: "${t.outcome}"` : " outcome: (none)";
    return `  ${t.id}  [${cat}]  ${t.title}.${outcome}`;
  });
  return [
    "Task id map (use the FIRST column as taskId for keep/adjust/drop):",
    ...lines,
  ].join("\n");
}

function verdictsLine(homework: Homework): string {
  const vs = homework.sectionVerdicts ?? {};
  const entries = Object.entries(vs);
  if (entries.length === 0) return "Persisted section verdicts: (none)";
  const out: string[] = ["Persisted section verdicts:"];
  for (const [cat, v] of entries) {
    if (!v) continue;
    const status = v.status ? `[${v.status}] ` : "";
    out.push(`  ${categoryMeta(cat as TaskCategory).label}: ${status}${v.text}`);
  }
  return out.join("\n");
}

function summaryLine(homework: Homework): string {
  const s = homework.evaluationSummary;
  if (!s) return "Evaluation summary: (none)";
  const parts: string[] = [];
  if (s.headline) parts.push(`Headline: ${s.headline}`);
  if (s.discussionTopics && s.discussionTopics.length > 0) {
    parts.push("Discussion topics:");
    for (const t of s.discussionTopics) {
      const tag = t.refTag ? ` ${t.refTag}` : "";
      parts.push(`  - ${t.text}${tag}`);
    }
  }
  if (parts.length === 0) return "Evaluation summary: (none)";
  return parts.join("\n");
}

function suggestionContract(): string {
  return `Return EXACTLY one JSON object (no prose, no markdown commentary). Schema:
{
  "recommendedMode": "refine" | "pivot" | "revert",
  "rationale": "<=2 sentences, clinician-facing, cautious 'suggest' wording",
  "taskChanges": [
    {
      "taskId": "<exact id from the map>",
      "verb": "keep" | "adjust" | "drop",
      "note": "optional, 1 short clause explaining why"
    },
    {
      "verb": "add",
      "title": "<short task title>",
      "category": "<valid category id>",
      "note": "optional, 1 short clause explaining why"
    }
  ]
}

Rules:
- Recommend the LEAST disruptive mode that addresses what evaluation revealed:
  - "refine" = the plan is mostly working; tweak a few things.
  - "pivot" = the plan is not working; try a new direction.
  - "revert" = a previous homework worked better; switch back.
- "keep" / "adjust" / "drop" entries MUST reference an existing task id from the map.
- "add" entries MUST include both title and category and MUST NOT include taskId.
- Include keep/adjust/drop entries for every existing task in the homework.
- Ground every decision in the captured outcomes, persisted section verdicts, and patient log digest.
- Do NOT invent tasks the clinician hasn't mentioned (only suggest additions when the evaluation clearly justifies them).`;
}

/* -------------------------------------------------------------------------- */
/* Request runner                                                             */
/* -------------------------------------------------------------------------- */

interface RunOptions {
  signal?: AbortSignal;
  onProgress?: (text: string) => void;
}

async function runJsonCall(
  systemPrompt: string,
  userMessage: string,
  opts: RunOptions = {},
): Promise<{ raw: string; parsed: unknown | null; error?: string }> {
  let acc = "";
  let errMsg: string | undefined;
  await streamChat(
    {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
    },
    {
      signal: opts.signal,
      onDelta: (d) => {
        acc += d;
        opts.onProgress?.(acc);
      },
      onDone: () => {},
      onError: (msg) => {
        errMsg = msg;
      },
    },
  );
  if (errMsg) return { raw: acc, parsed: null, error: errMsg };
  return { raw: acc, parsed: extractJsonBlock(acc) };
}

/* -------------------------------------------------------------------------- */
/* Parser                                                                     */
/* -------------------------------------------------------------------------- */

function parseSuggestion(
  raw: unknown,
  homework: Homework,
): IterationSuggestion | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const mode = asString(obj.recommendedMode) as IterationMode;
  if (!["refine", "pivot", "revert"].includes(mode)) return null;
  const rationale = asString(obj.rationale).trim().slice(0, 320);
  if (!rationale) return null;

  const taskIds = new Set(homework.tasks.map((t) => t.id));
  const validCats = new Set<string>(sectionOrder);

  const taskChanges: IterationTaskChange[] = [];
  for (const c of asArray<Record<string, unknown>>(obj.taskChanges)) {
    const verb = asString(c.verb) as TaskChangeVerb;
    if (!["keep", "adjust", "drop", "add"].includes(verb)) continue;
    if (verb === "add") {
      const title = asString(c.title).trim();
      const category = asString(c.category) as TaskCategory;
      if (!title) continue;
      if (!validCats.has(category)) continue;
      const note = c.note ? asString(c.note).slice(0, 200) : "";
      const entry: IterationTaskChange = { verb, title: title.slice(0, 160), category };
      if (note) entry.note = note;
      taskChanges.push(entry);
      continue;
    }
    const taskId = asString(c.taskId);
    if (!taskIds.has(taskId)) continue;
    const note = c.note ? asString(c.note).slice(0, 200) : "";
    const entry: IterationTaskChange = { verb, taskId };
    if (note) entry.note = note;
    taskChanges.push(entry);
  }

  return {
    recommendedMode: mode,
    rationale,
    taskChanges,
    issuedAt: new Date().toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/* Public request helper                                                      */
/* -------------------------------------------------------------------------- */

export interface IterationSuggestionResult {
  suggestion: IterationSuggestion | null;
  raw: string;
  error?: string;
}

export async function requestIterationSuggestion(
  homework: Homework,
  patient: Patient | undefined,
  opts: RunOptions = {},
): Promise<IterationSuggestionResult> {
  const system = [
    packetContext(homework, patient),
    "",
    "--- ITERATION SUGGESTION TASK ---",
    "The clinician just finished evaluating this homework. Recommend how to iterate the next homework, using captured outcomes, persisted section verdicts, and the evaluation summary below.",
    validCategoriesLine(),
    taskIdsLine(homework),
    "",
    verdictsLine(homework),
    "",
    summaryLine(homework),
    "",
    formatRefIndex(homework),
    "",
    suggestionContract(),
  ].join("\n");
  const userMessage =
    "Suggest how to iterate this homework based on the evaluation outputs above. Return JSON only.";
  const { raw, parsed, error } = await runJsonCall(system, userMessage, opts);
  return {
    suggestion: parsed ? parseSuggestion(parsed, homework) : null,
    raw,
    error,
  };
}
