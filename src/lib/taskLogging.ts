import type { TaskCategory, TaskLoggingFormat } from "@/types";

interface TaskLike {
  title?: string;
  detail?: string;
  frequency?: string;
  category?: TaskCategory;
  expectedLogFormat?: TaskLoggingFormat;
}

export interface LoggingCadence {
  perDay: number;
  label: string;
}

const CADENCE_PATTERNS: Array<{ re: RegExp; perDay: number; label: string }> = [
  { re: /\b(2x\/day|twice daily|twice per day|bid|twice)\b/i, perDay: 2, label: "twice daily" },
  { re: /\b(3x\/day|three times daily|three times per day|tid)\b/i, perDay: 3, label: "three times daily" },
  { re: /\b(2x\/week|twice weekly|twice a week)\b/i, perDay: 2 / 7, label: "twice weekly" },
  { re: /\b(weekly|once a week|1x\/week)\b/i, perDay: 1 / 7, label: "weekly" },
  { re: /\b(once daily|daily|every day|qd|once)\b/i, perDay: 1, label: "daily" },
];

function parseCadenceToken(raw?: string): LoggingCadence | null {
  const token = (raw ?? "").trim().toLowerCase();
  if (!token) return null;
  for (const p of CADENCE_PATTERNS) {
    if (p.re.test(token)) return { perDay: p.perDay, label: p.label };
  }
  if (token.includes("monthly") || token.includes("once per month")) {
    return { perDay: 1 / 30, label: "monthly" };
  }
  return null;
}

function parseDeclaredCadence(detail?: string, frequency?: string): LoggingCadence | null {
  const fromField = parseCadenceToken(frequency);
  if (fromField) return fromField;
  const raw = (detail ?? "").trim();
  if (!raw) return null;
  const m = raw.match(/logging frequency:\s*([^.]+)\.?/i);
  if (!m) return null;
  const token = m[1].trim().toLowerCase();
  const fromDetail = parseCadenceToken(token);
  if (fromDetail) return fromDetail;
  return null;
}

function strongFormatFromRequirement(task: TaskLike): TaskLoggingFormat | null {
  const text = `${task.title ?? ""} ${task.detail ?? ""}`.toLowerCase();
  if (/ketone|ketones/.test(text)) return "numeric";
  if (/glucose|blood sugar|a1c|blood pressure|bp|weight|step/.test(text)) {
    return "numeric";
  }
  if (/pain|tremor|stiffness|severity|headache|rating|scale/.test(text)) {
    return "likert";
  }
  if (/journal|diary|describe|write|note|barrier|question/.test(text)) {
    return "note";
  }
  return null;
}

export function inferExpectedLogFormat(task: TaskLike): TaskLoggingFormat {
  if (task.expectedLogFormat) return task.expectedLogFormat;
  const strong = strongFormatFromRequirement(task);
  if (strong) return strong;
  return "checkbox";
}

export function inferLoggingCadence(task: TaskLike): LoggingCadence {
  const declared = parseDeclaredCadence(task.detail, task.frequency);
  if (declared) return declared;
  const text = `${task.title ?? ""} ${task.frequency ?? ""} ${task.detail ?? ""}`.toLowerCase();
  for (const p of CADENCE_PATTERNS) {
    if (p.re.test(text)) return { perDay: p.perDay, label: p.label };
  }
  const format = inferExpectedLogFormat(task);
  if (format === "numeric" || format === "likert" || format === "checkbox") {
    return { perDay: 1, label: "daily" };
  }
  return { perDay: 1 / 7, label: "weekly" };
}

export function ensureDetailHasLoggingFrequency(task: TaskLike): string | undefined {
  const base = (task.detail ?? "")
    .replace(/\s*logging format:\s*[^.]+\.?/gi, " ")
    .replace(/\s*logging frequency:\s*[^.]+\.?/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const format = inferExpectedLogFormat(task);
  const cadence = inferLoggingCadence(task);
  const suffix = `Logging format: ${format}. Logging frequency: ${cadence.label}.`;
  return base ? `${base} ${suffix}` : suffix;
}
