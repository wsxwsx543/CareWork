import { buildSystemPrompt, streamChat } from "@/lib/ai";
import { orderedTasks } from "@/lib/refs";
import type { Homework, HomeworkTask, Patient, PatientLogEntry, TaskStatus } from "@/types";
import {
  inferExpectedLogFormat,
  inferLoggingCadence,
} from "@/lib/taskLogging";

interface RunOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  startDate?: string;
  endDate?: string;
}

export interface SyntheticTaskReview {
  taskId: string;
  status: TaskStatus;
  patientResponse?: string;
  outcome?: string;
  log?: PatientLogEntry[];
}

export interface SyntheticReviewResult {
  tasks: SyntheticTaskReview[] | null;
  raw: string;
  error?: string;
}

const FENCE_RE = /```(?:json)?\s*([\s\S]*?)```/i;

function stripTrailingCommas(json: string): string {
  return json.replace(/,\s*([}\]])/g, "$1");
}

function tryParseJson(body: string): unknown | null {
  const candidates = [body, stripTrailingCommas(body)];
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // continue
    }
  }
  return null;
}

function extractBalancedJson(body: string, open: "{" | "["): unknown | null {
  const close = open === "{" ? "}" : "]";
  const start = body.indexOf(open);
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < body.length; i++) {
    const ch = body[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return tryParseJson(body.slice(start, i + 1));
    }
  }
  return null;
}

function extractJsonBlock(raw: string): unknown | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const fenced = trimmed.match(FENCE_RE);
  const body = fenced ? fenced[1].trim() : trimmed;
  const direct = tryParseJson(body);
  if (direct !== null) return direct;
  return extractBalancedJson(body, "{") ?? extractBalancedJson(body, "[");
}

function normalizeIsoDate(raw: string): string {
  const trimmed = raw.trim();
  const direct = trimmed.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(direct)) return direct;
  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return "";
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function addDaysIso(startIso: string, days: number): string {
  const d = new Date(`${startIso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

interface WindowBounds {
  start: string;
  end: string;
}

const DEFAULT_WINDOW_DAYS = 90;

function windowDays(window: WindowBounds): number {
  const ms = Date.parse(`${window.end}T00:00:00`) - Date.parse(`${window.start}T00:00:00`);
  if (!Number.isFinite(ms) || ms <= 0) return DEFAULT_WINDOW_DAYS;
  return Math.max(1, Math.round(ms / (24 * 60 * 60 * 1000)));
}

function resolveWindow(opts: RunOptions): WindowBounds {
  const today = todayIso();
  const end = opts.endDate ?? today;
  // Default to about three months unless the caller specifies bounds.
  const start = opts.startDate ?? addDaysIso(end, -DEFAULT_WINDOW_DAYS);
  return { start, end };
}

interface DataShape {
  kind: PatientLogEntry["kind"];
  reqPerDay: number;
  scaleMax?: number;
  valueLabel?: string;
}

function inferTaskDataShape(task: HomeworkTask): DataShape {
  const text = `${task.title} ${task.detail ?? ""}`.toLowerCase();
  const expectedFormat = inferExpectedLogFormat(task);
  // Guardrail: glucose tracking must always be numeric/value, regardless of
  // any mistaken format suggestion from upstream prompts.
  if (/ketone|ketones/.test(text)) {
    return {
      kind: "value",
      reqPerDay: inferLoggingCadence(task).perDay,
      valueLabel: "Ketone",
    };
  }
  if (/glucose|blood sugar|a1c/.test(text)) {
    return {
      kind: "value",
      reqPerDay: inferLoggingCadence(task).perDay,
      valueLabel: "Glucose",
    };
  }
  if (expectedFormat === "note") {
    return { kind: "note", reqPerDay: inferLoggingCadence(task).perDay };
  }
  if (expectedFormat === "numeric") {
    const cadence = inferLoggingCadence(task).perDay;
    if (/blood pressure|bp/.test(text)) {
      return { kind: "value", reqPerDay: cadence, valueLabel: "BP" };
    }
    return { kind: "value", reqPerDay: cadence, valueLabel: "Value" };
  }
  if (expectedFormat === "likert") {
    return {
      kind: "scale",
      reqPerDay: inferLoggingCadence(task).perDay,
      scaleMax: 10,
    };
  }
  if (expectedFormat === "checkbox") {
    return { kind: "check", reqPerDay: inferLoggingCadence(task).perDay };
  }
  if (/twice daily|2x\/day|bid/.test(text)) return { kind: "check", reqPerDay: 2 };
  if (/2x\/week|twice weekly/.test(text)) return { kind: "check", reqPerDay: 2 / 7 };
  if (/weekly/.test(text)) return { kind: "scale", reqPerDay: 1 / 7, scaleMax: 10 };
  if (/glucose|blood sugar|a1c/.test(text)) return { kind: "value", reqPerDay: 1, valueLabel: "Glucose" };
  if (/blood pressure|bp/.test(text)) return { kind: "value", reqPerDay: 1, valueLabel: "BP" };
  if (/weight|steps|distance/.test(text)) return { kind: "value", reqPerDay: 1, valueLabel: "Value" };
  if (/pain|tremor|stiffness|severity|headache/.test(text)) return { kind: "scale", reqPerDay: 1, scaleMax: 10 };
  if (/log|journal|diary|report|note/.test(text)) return { kind: "note", reqPerDay: 1 };
  if (/watch|education|video|handout|class/.test(text)) return { kind: "check", reqPerDay: 1 / 7 };
  return { kind: "check", reqPerDay: 1 };
}

function parseAiLogEntry(
  raw: unknown,
  task: HomeworkTask,
): PatientLogEntry | null {
  const row = asRecord(raw);
  if (!row) return null;
  const shape = inferTaskDataShape(task).kind;
  const at = normalizeIsoDate(
    asString(row.at || row.date || row.loggedAt || row.timestamp),
  );
  if (!at) return null;
  const out: PatientLogEntry = { at, kind: shape };
  if (shape === "check") {
    const rawDone = row.done ?? row.checked ?? row.completed;
    if (typeof rawDone === "boolean") out.done = rawDone;
    else if (typeof rawDone === "string") out.done = /(true|yes|done|1)/i.test(rawDone);
    else out.done = false;
  } else if (shape === "scale") {
    const value = Number(row.value ?? row.score ?? row.rating);
    if (!Number.isFinite(value)) return null;
    out.value = value;
    const max = Number(row.max ?? row.scaleMax ?? row.ceiling);
    out.max = Number.isFinite(max) ? max : 10;
  } else if (shape === "value") {
    const value = Number(row.value ?? row.numericValue ?? row.measurement);
    const display = asString(row.display ?? row.textValue ?? row.reading).trim();
    if (!Number.isFinite(value) && !display) return null;
    if (Number.isFinite(value)) out.value = value;
    if (display) out.display = display;
    const label = asString(row.label ?? row.metric ?? row.name).trim();
    if (label) out.label = label;
  } else if (shape === "note") {
    const note = asString(row.note ?? row.text ?? row.comment).trim();
    if (!note) return null;
    out.note = note;
  }
  const note = asString(row.note ?? row.text ?? row.comment).trim();
  if (note) out.note = note;
  return out;
}

function normalizeTaskStatus(raw: unknown): TaskStatus | null {
  const token = asString(raw).trim().toLowerCase();
  if (!token) return null;
  if (token === "done" || token === "completed" || token === "complete") return "done";
  if (token === "in_progress" || token === "in progress" || token === "ongoing") return "in_progress";
  if (token === "skipped" || token === "missed") return "skipped";
  if (token === "pending" || token === "not_started" || token === "not started") return "pending";
  return null;
}

function normalizeLogToWindow(log: PatientLogEntry[], window: WindowBounds): PatientLogEntry[] {
  const bounded = log
    .filter((e) => e.at >= window.start && e.at <= window.end)
    .sort((a, b) => a.at.localeCompare(b.at));
  if (bounded.length === 0) return bounded;
  // Keep per-task shape but force a shared window boundary across tasks.
  bounded[0] = { ...bounded[0], at: window.start };
  bounded[bounded.length - 1] = {
    ...bounded[bounded.length - 1],
    at: window.end,
  };
  return bounded.sort((a, b) => a.at.localeCompare(b.at));
}

function resolveTaskFromRow(
  item: Record<string, unknown>,
  homework: Homework,
  ordered: HomeworkTask[],
): HomeworkTask | undefined {
  const taskById = new Map(homework.tasks.map((t) => [t.id, t]));
  const taskByTitle = new Map(homework.tasks.map((t) => [t.title.trim().toLowerCase(), t]));
  const taskIdRaw = asString(item.taskId || item.task_id || item.id).trim();
  if (taskIdRaw) {
    const direct = taskById.get(taskIdRaw);
    if (direct) return direct;
    const indexMatch = taskIdRaw.match(/^[TtDd](\d+)$/);
    if (indexMatch) {
      const idx = Number(indexMatch[1]) - 1;
      if (idx >= 0 && idx < ordered.length) return ordered[idx];
    }
    const numeric = Number(taskIdRaw);
    if (Number.isInteger(numeric) && numeric >= 1 && numeric <= ordered.length) {
      return ordered[numeric - 1];
    }
  }
  const titleKey = asString(item.title || item.taskTitle).trim().toLowerCase();
  if (titleKey) {
    const exact = taskByTitle.get(titleKey);
    if (exact) return exact;
    return homework.tasks.find(
      (t) =>
        t.title.trim().toLowerCase().includes(titleKey) ||
        titleKey.includes(t.title.trim().toLowerCase()),
    );
  }
  return undefined;
}

function extractTaskRows(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return asArray<Record<string, unknown>>(raw);
  const obj = asRecord(raw);
  if (!obj) return [];
  const tasks = asArray<Record<string, unknown>>(obj.tasks);
  if (tasks.length > 0) return tasks;
  const items = asArray<Record<string, unknown>>(obj.items);
  if (items.length > 0) return items;
  const data = asArray<Record<string, unknown>>(obj.data);
  if (data.length > 0) return data;
  return [];
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRandom(seed: number): () => number {
  let s = (seed || 1) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Every date the patient is expected to log on, across the whole window.
 * Cadences >= 1/day repeat the same date; sub-daily cadences step by the
 * matching number of days. This is what makes a 90-day window actually
 * render ~90 cells instead of however few points the model felt like
 * emitting.
 */
function expectedDateSeries(window: WindowBounds, reqPerDay: number): string[] {
  const days = windowDays(window);
  const dates: string[] = [];
  if (reqPerDay >= 1) {
    const perDay = Math.max(1, Math.round(reqPerDay));
    for (let d = 0; d <= days; d++) {
      const at = addDaysIso(window.start, d);
      for (let k = 0; k < perDay; k++) dates.push(at);
    }
    return dates;
  }
  const step = Math.max(1, Math.round(1 / Math.max(reqPerDay, 1 / days)));
  for (let d = 0; d <= days; d += step) {
    dates.push(addDaysIso(window.start, d));
  }
  if (dates[dates.length - 1] !== window.end) dates.push(window.end);
  return dates;
}

/** Sample a numeric series at a normalized position, interpolating between points. */
function sampleSeries(values: number[], t: number): number | null {
  if (values.length === 0) return null;
  if (values.length === 1) return values[0];
  const pos = t * (values.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(values.length - 1, lo + 1);
  const frac = pos - lo;
  return values[lo] + (values[hi] - values[lo]) * frac;
}

function valueRangeFor(label: string): { min: number; max: number; base: number } {
  const l = label.toLowerCase();
  if (l.includes("glucose") || l.includes("sugar")) return { min: 88, max: 172, base: 126 };
  if (l.includes("ketone")) return { min: 0.1, max: 1.2, base: 0.4 };
  if (l.includes("bp") || l.includes("pressure")) return { min: 112, max: 152, base: 132 };
  if (l.includes("weight")) return { min: 158, max: 172, base: 165 };
  if (l.includes("step")) return { min: 1800, max: 9200, base: 5200 };
  return { min: 60, max: 140, base: 100 };
}

const FALLBACK_NOTES = [
  "Logged this at home.",
  "Busy day, squeezed it in.",
  "Felt steadier today.",
  "Ran late but got it done.",
  "Kept up my usual routine.",
];

/**
 * Build a log that covers the entire window at the task's cadence. Any
 * entries the model returned are used as the shape of the trend (adherence
 * rate, value range, notes) so the densified series still reflects the
 * generated narrative instead of overwriting it with boilerplate.
 */
function buildCoveredLog(
  task: HomeworkTask,
  window: WindowBounds,
  aiLog: PatientLogEntry[] | undefined,
): PatientLogEntry[] {
  const shape = inferTaskDataShape(task);
  const dates = expectedDateSeries(window, shape.reqPerDay);
  const rand = seededRandom(hashString(task.id || task.title));
  const source = (aiLog ?? []).filter((e) => e.kind === shape.kind);
  const notes = source.map((e) => e.note?.trim()).filter((n): n is string => Boolean(n));

  if (shape.kind === "check") {
    const decided = source.filter((e) => typeof e.done === "boolean");
    const adherence =
      decided.length > 0
        ? decided.filter((e) => e.done === true).length / decided.length
        : 0.78;
    // Keep it plausible: never a perfect or near-empty streak.
    const rate = Math.min(0.94, Math.max(0.45, adherence));
    return dates.map((at, i) => {
      const entry: PatientLogEntry = { at, kind: "check", done: rand() < rate };
      if (notes.length > 0 && i % 11 === 0) entry.note = notes[i % notes.length];
      return entry;
    });
  }

  if (shape.kind === "scale") {
    const max = source.find((e) => typeof e.max === "number")?.max ?? shape.scaleMax ?? 10;
    const values = source
      .map((e) => e.value)
      .filter((v): v is number => typeof v === "number");
    return dates.map((at, i) => {
      const t = dates.length > 1 ? i / (dates.length - 1) : 0;
      const trend = sampleSeries(values, t) ?? max * 0.45;
      const jitter = (rand() - 0.5) * Math.max(1, max * 0.18);
      const value = Math.round(Math.min(max, Math.max(0, trend + jitter)));
      const entry: PatientLogEntry = { at, kind: "scale", value, max };
      if (notes.length > 0 && i % 13 === 0) entry.note = notes[i % notes.length];
      return entry;
    });
  }

  if (shape.kind === "value") {
    const label = source.find((e) => e.label)?.label ?? shape.valueLabel ?? "Value";
    const isBp = /bp|pressure/i.test(label);
    const range = valueRangeFor(label);
    const values = source
      .map((e) => e.value)
      .filter((v): v is number => typeof v === "number");
    return dates.map((at, i) => {
      const t = dates.length > 1 ? i / (dates.length - 1) : 0;
      const trend = sampleSeries(values, t) ?? range.base;
      const jitter = (rand() - 0.5) * (range.max - range.min) * 0.22;
      const raw = Math.min(range.max, Math.max(range.min, trend + jitter));
      const value = range.max <= 2 ? Math.round(raw * 10) / 10 : Math.round(raw);
      const entry: PatientLogEntry = { at, kind: "value", value, label };
      entry.display = isBp
        ? `${value}/${Math.round(value * 0.63)}`
        : `${value}`;
      if (notes.length > 0 && i % 13 === 0) entry.note = notes[i % notes.length];
      return entry;
    });
  }

  return dates.map((at, i) => ({
    at,
    kind: "note",
    note:
      notes.length > 0
        ? notes[i % notes.length]
        : FALLBACK_NOTES[i % FALLBACK_NOTES.length],
  }));
}

function buildDeterministicFallback(
  homework: Homework,
  window: WindowBounds,
): SyntheticTaskReview[] {
  const ordered = orderedTasks(homework);
  return ordered.map((task, idx) => ({
    taskId: task.id,
    status: idx % 2 === 0 ? "done" : "in_progress",
    patientResponse:
      idx % 2 === 0
        ? "I've been keeping up with this at home when I can."
        : "Some days are harder, but I'm still trying to follow the plan.",
    log: normalizeLogToWindow(buildCoveredLog(task, window, undefined), window),
  }));
}

function parseSyntheticTasks(
  raw: unknown,
  homework: Homework,
  window: WindowBounds,
): SyntheticTaskReview[] | null {
  const ordered = orderedTasks(homework);
  const rowsRaw = extractTaskRows(raw);
  if (rowsRaw.length === 0) return null;
  const rows: SyntheticTaskReview[] = [];
  for (let i = 0; i < rowsRaw.length; i++) {
    const item = rowsRaw[i];
    let task = resolveTaskFromRow(item, homework, ordered);
    if (!task && i < ordered.length) task = ordered[i];
    if (!task) continue;
    const status = normalizeTaskStatus(item.status) ?? "in_progress";
    const patientResponse = asString(item.patientResponse).trim();
    const row: SyntheticTaskReview = { taskId: task.id, status };
    if (patientResponse) row.patientResponse = patientResponse.slice(0, 220);
    // Clinician notes (outcome) are filled by the clinician at evaluation — not synthesized.
    const logRaw = Array.isArray(item.log)
      ? item.log
      : Array.isArray(item.logs)
        ? item.logs
        : Array.isArray(item.entries)
          ? item.entries
          : [];
    const parsedLog = asArray<unknown>(logRaw)
      .map((entry) => parseAiLogEntry(entry, task))
      .filter((entry): entry is PatientLogEntry => Boolean(entry))
      .sort((a, b) => a.at.localeCompare(b.at));
    row.log = normalizeLogToWindow(parsedLog, window);
    rows.push(row);
  }
  return rows.length > 0 ? rows : null;
}

function expectedCountRange(reqPerDay: number, days: number): { expected: number; min: number; max: number } {
  const expected = Math.max(0, Math.round(reqPerDay * days));
  // Allow misses while keeping plausible density.
  const min = Math.max(0, Math.floor(expected * 0.55));
  const max = Math.max(min, Math.ceil(expected * 1.05));
  return { expected, min, max };
}

/** Fraction of the expected cadence a model log must already hit to be kept as-is. */
const MIN_COVERAGE_RATIO = 0.85;

function logCoversWindow(
  log: PatientLogEntry[] | undefined,
  task: HomeworkTask,
  window: WindowBounds,
): boolean {
  if (!log || log.length === 0) return false;
  const target = expectedDateSeries(window, inferTaskDataShape(task).reqPerDay).length;
  return log.length >= Math.max(2, Math.floor(target * MIN_COVERAGE_RATIO));
}

/**
 * Models reliably emit only a handful of dated entries no matter what the
 * prompt asks for, so anything sparser than the task's cadence is expanded
 * to span the full window using the model's own trend as the seed.
 */
function withCoveredLog(
  row: SyntheticTaskReview,
  task: HomeworkTask | undefined,
  window: WindowBounds,
): SyntheticTaskReview {
  if (!task) return row;
  if (logCoversWindow(row.log, task, window)) return row;
  return {
    ...row,
    log: normalizeLogToWindow(buildCoveredLog(task, window, row.log), window),
  };
}

function taskIdMap(homework: Homework, window: WindowBounds): string {
  const days = windowDays(window);
  return homework.tasks
    .map(
      (t) => {
        const shape = inferTaskDataShape(t);
        const cadence = inferLoggingCadence(t).label;
        const count = expectedCountRange(shape.reqPerDay, days);
        return `- ${t.id} | ${t.category} | ${t.title} | frequency=${t.frequency ?? "unspecified"} | expectedLogFormat=${t.expectedLogFormat ?? "unspecified"} | expectedKind=${shape.kind} | cadence=${cadence} | expectedPoints~${count.expected} (allow misses ${count.min}-${count.max})`;
      },
    )
    .join("\n");
}

function datapointGuidance(window: WindowBounds): string {
  const days = windowDays(window);
  return `Datapoint count rules (window-aware):
- For each task, calculate expected datapoints from cadence × window days.
- Window days = endDate - startDate = ${days} days.
- Daily checkbox example: expected ~${days} datapoints (one per day), with misses allowed (e.g. roughly ${Math.max(1, Math.floor(days * 0.55))}-${Math.ceil(days * 1.05)}).
- Once-weekly example over ~3 months: expected about 12-13 datapoints.
- Use this logic for numeric, likert, checkbox, and note logs; do not output arbitrary counts.`;
}

function contract(window: WindowBounds): string {
  return `Return EXACTLY one JSON object with this schema:
{
  "tasks": [
    {
      "taskId": "<exact task id from map>",
      "status": "done" | "in_progress" | "skipped",
      "patientResponse": "short first-person patient voice quote about their own experience (I/my/me)",
      "log": [
        {
          "at": "YYYY-MM-DD",
          "kind": "check" | "scale" | "value" | "note",
          "done": true,
          "value": 1,
          "max": 2,
          "label": "BP",
          "display": "138/86",
          "note": "optional brief note"
        }
      ]
    }
  ]
}

Hard requirements:
- Generate entries for EVERY task id from the map.
- Match the style used in Anika Whitfield review data: compact patientResponse text + realistic dated logs.
- patientResponse MUST be from the patient perspective, in first person ("I", "my", "me"), sounding like what the patient says in a visit.
- patientResponse MUST NOT summarize logs, trends, adherence rates, or calculated progress.
- Avoid clinician/research narrator wording like "the patient", "logs indicate", "data shows", "adherence was".
- Keep patientResponse concrete and experiential (symptoms, barriers, routines, feelings, confidence, intent), 1-2 short sentences max.
- For each task, reason about the required data type before generating logs:
  - FIRST honor each task's explicit expectedLogFormat field when present.
  - Use the task frequency field first, then task detail text ("Logging frequency: ...") to determine cadence.
  - Glucose / blood sugar / A1c tracking MUST be numeric value logs (never checkbox).
  - numeric value (e.g. glucose, BP),
  - Likert/scale (e.g. pain/tremor),
  - adherence check,
  - free-text note.
- Ensure mixed satisfaction: at least one task should look satisfied (done/positive patientResponse and logs), and at least one unsatisfied (skipped or weaker adherence in logs). Do NOT include clinician outcome notes — those are entered by the clinician at the visit.
- Keep all logs inside the provided time window.
- The logging window should span about three months (around 90 days) when no explicit window is provided. Do not stop after 7–14 days.
- The number of datapoints per task MUST be computed from cadence and the time window, while allowing realistic misses.
- Do NOT use arbitrary random counts disconnected from cadence.
${datapointGuidance(window)}
- Keep it plausible for the patient context and homework goals.
- Output JSON only, no markdown.`;
}

function retryContract(): string {
  return `Return EXACTLY one JSON object with a "tasks" array. No prose.
Example:
{"tasks":[{"taskId":"t1","status":"in_progress","patientResponse":"...","log":[{"at":"2026-01-01","kind":"value","label":"Glucose","value":128,"display":"128 mg/dL","note":"..."}]}]}
Use only taskId values from the provided map.
patientResponse rules:
- First-person patient voice only ("I/my/me")
- No third-person summaries ("the patient", "data shows", "logs indicate")
- Describe lived experience, barriers, or routine; not a synthesis summary.`;
}

export async function requestSyntheticReviewData(
  homework: Homework,
  patient: Patient | undefined,
  opts: RunOptions = {},
): Promise<SyntheticReviewResult> {
  const window = resolveWindow(opts);
  const system = [
    buildSystemPrompt({
      chips: [
        { id: "patient", label: "Patient", enabled: true },
        { id: "homework", label: "Homework", enabled: true },
        { id: "ehr", label: "EHR", enabled: false },
        { id: "labs", label: "Labs", enabled: false },
        { id: "meds", label: "Meds", enabled: false },
      ],
      patient,
      homework,
      phase: "evaluate",
    }),
    "",
    "--- SYNTHETIC REVIEW DATA TASK ---",
    "You are generating synthetic patient review data for research prototyping.",
    "Follow the same format/style used by the seeded Anika Whitfield review data.",
    "Task id map:",
    taskIdMap(homework, window),
    "",
    `Time window: ${window.start} to ${window.end}.`,
    "",
    contract(window),
  ].join("\n");

  const runOnce = async (promptSystem: string): Promise<{ raw: string; err?: string }> => {
    const ac = new AbortController();
    const timeoutMs = opts.timeoutMs ?? 60000;
    const timeoutId = setTimeout(() => ac.abort(), timeoutMs);
    if (opts.signal) {
      opts.signal.addEventListener("abort", () => ac.abort(), { once: true });
    }

    let acc = "";
    let errMsg: string | undefined;
    try {
      await streamChat(
        {
          messages: [
            { role: "system", content: promptSystem },
            { role: "user", content: "Generate synthetic review data now. Return JSON only." },
          ],
        },
        {
          signal: ac.signal,
          onDelta: (d) => {
            acc += d;
          },
          onDone: () => {},
          onError: (msg) => {
            errMsg = msg;
          },
        },
      );
    } finally {
      clearTimeout(timeoutId);
    }
    return { raw: acc, err: errMsg };
  };
  const first = await runOnce(system);
  if (!first.err) {
    const parsed = extractJsonBlock(first.raw);
    const tasks = parseSyntheticTasks(parsed, homework, window);
    if (tasks) {
      return {
        tasks: mergeSyntheticTasks(homework, tasks, window),
        raw: first.raw,
      };
    }
  }
  const second = await runOnce([system, "", retryContract()].join("\n"));
  if (second.err) return { tasks: null, raw: `${first.raw}\n\n${second.raw}`, error: second.err };
  const parsedRetry = extractJsonBlock(second.raw);
  const tasksRetry = parseSyntheticTasks(parsedRetry, homework, window);
  if (tasksRetry) {
    return {
      tasks: mergeSyntheticTasks(homework, tasksRetry, window),
      raw: `${first.raw}\n\n${second.raw}`,
    };
  }

  // Final AI-only recovery: synthesize each task independently with a strict
  // object schema, then merge successful task-level outputs.
  const perTaskResults: SyntheticTaskReview[] = [];
  let perTaskRaw = "";
  for (const task of homework.tasks) {
    const shape = inferTaskDataShape(task);
    const cadence = inferLoggingCadence(task).label;
    const singleTaskSystem = [
      buildSystemPrompt({
        chips: [
          { id: "patient", label: "Patient", enabled: true },
          { id: "homework", label: "Homework", enabled: true },
          { id: "ehr", label: "EHR", enabled: false },
          { id: "labs", label: "Labs", enabled: false },
          { id: "meds", label: "Meds", enabled: false },
        ],
        patient,
        homework,
        phase: "evaluate",
      }),
      "",
      "--- SINGLE TASK SYNTHETIC REVIEW TASK ---",
      `Task id: ${task.id}`,
      `Task title: ${task.title}`,
      `Expected data kind: ${shape.kind}`,
      `Expected cadence: ${cadence}`,
      `Time window: ${window.start} to ${window.end}.`,
      datapointGuidance(window),
      `patientResponse must be first-person patient voice ("I/my/me"), focused on lived experience/barriers/routine, and must NOT summarize logs or trends.`,
      `Return EXACTLY one JSON object:
{"taskId":"${task.id}","status":"done|in_progress|skipped","patientResponse":"...","log":[{"at":"YYYY-MM-DD","kind":"${shape.kind}","value":1,"max":10,"done":true,"label":"...","display":"...","note":"..."}]}`,
    ].join("\n");
    const taskRun = await runOnce(singleTaskSystem);
    perTaskRaw += `\n\n[task:${task.id}]\n${taskRun.raw}`;
    const taskFallback = buildDeterministicFallback(
      { ...homework, tasks: [task] },
      window,
    )[0];
    if (!taskFallback) continue;
    if (taskRun.err) {
      perTaskResults.push(taskFallback);
      continue;
    }
    const parsedTask = extractJsonBlock(taskRun.raw);
    const row = asRecord(parsedTask);
    if (!row) {
      perTaskResults.push(taskFallback);
      continue;
    }
    const status = normalizeTaskStatus(row.status) ?? "in_progress";
    const logRaw = Array.isArray(row.log)
      ? row.log
      : Array.isArray(row.logs)
        ? row.logs
        : [];
    const log = asArray<unknown>(logRaw)
      .map((entry) => parseAiLogEntry(entry, task))
      .filter((entry): entry is PatientLogEntry => Boolean(entry))
      .sort((a, b) => a.at.localeCompare(b.at));
    perTaskResults.push(
      withCoveredLog(
        {
          taskId: task.id,
          status,
          patientResponse:
            asString(row.patientResponse).trim() || taskFallback.patientResponse,
          log: normalizeLogToWindow(log, window),
        },
        task,
        window,
      ),
    );
  }
  if (perTaskResults.length > 0) {
    const merged = mergeSyntheticTasks(homework, perTaskResults, window);
    return {
      tasks: merged,
      raw: `${first.raw}\n\n${second.raw}\n${perTaskRaw}`,
    };
  }

  const fallback = buildDeterministicFallback(homework, window);
  return {
    tasks: fallback,
    raw: `${first.raw}\n\n${second.raw}\n${perTaskRaw}\n\n[fallback:deterministic]`,
  };
}

function mergeSyntheticTasks(
  homework: Homework,
  partial: SyntheticTaskReview[],
  window: WindowBounds,
): SyntheticTaskReview[] {
  const byId = new Map(partial.map((row) => [row.taskId, row]));
  const fallback = buildDeterministicFallback(homework, window);
  const taskById = new Map(homework.tasks.map((t) => [t.id, t]));
  return fallback.map((row) => {
    const ai = byId.get(row.taskId);
    if (!ai) return row;
    return withCoveredLog(ai, taskById.get(row.taskId), window);
  });
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
