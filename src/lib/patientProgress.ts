import type { HomeworkTask, PatientLogEntry, TaskLoggingFormat } from "@/types";
import { inferLoggingCadence } from "@/lib/taskLogging";

type LogShape = "check" | "scale" | "value" | "note" | "mixed" | "empty";

function classifyLog(log: PatientLogEntry[] | undefined): LogShape {
  if (!log?.length) return "empty";
  const kinds = new Set(log.map((e) => e.kind));
  if (kinds.size === 1) return Array.from(kinds)[0] as LogShape;
  return "mixed";
}

function expectedShapeForFormat(
  format: TaskLoggingFormat | undefined,
): LogShape | null {
  if (!format) return null;
  if (format === "checkbox") return "check";
  if (format === "likert") return "scale";
  if (format === "numeric") return "value";
  if (format === "note") return "note";
  return null;
}

function normalizeLogForShape(
  log: PatientLogEntry[] | undefined,
  shape: LogShape,
): PatientLogEntry[] {
  if (!log) return [];
  if (shape === "mixed" || shape === "empty") return log;
  return log.filter((e) => e.kind === shape);
}

/** How the patient completed this task, derived from their activity log. */
export function patientCompletion(
  task: HomeworkTask,
): { done: number; total: number } | null {
  const { log } = task;
  if (!log?.length) return null;
  const shape = expectedShapeForFormat(task.expectedLogFormat) ?? classifyLog(log);
  const relevant = normalizeLogForShape(log, shape);
  if (relevant.length === 0) return { done: 0, total: log.length };

  const cadence = inferLoggingCadence(task);
  const expectedByCadence = Math.max(
    1,
    Math.round(60 * cadence.perDay),
  );

  if (shape === "check") {
    return {
      done: relevant.filter((e) => e.done === true).length,
      total: Math.max(relevant.length, expectedByCadence),
    };
  }

  if (shape === "scale") {
    const valid = relevant.filter((e) => typeof e.value === "number");
    return { done: valid.length, total: Math.max(relevant.length, expectedByCadence) };
  }

  if (shape === "value") {
    const valid = relevant.filter(
      (e) => e.display != null || typeof e.value === "number",
    );
    return { done: valid.length, total: Math.max(relevant.length, expectedByCadence) };
  }

  if (shape === "note") {
    const valid = relevant.filter((e) => (e.note ?? "").trim().length > 0);
    return { done: valid.length, total: Math.max(relevant.length, expectedByCadence) };
  }

  let done = 0;
  for (const e of relevant) {
    if (e.kind === "check" && e.done === true) done++;
    else if (e.kind === "scale" && typeof e.value === "number") done++;
    else if (
      e.kind === "value" &&
      (e.display != null || typeof e.value === "number")
    )
      done++;
    else if (e.kind === "note" && (e.note ?? "").trim()) done++;
  }
  return { done, total: Math.max(relevant.length, expectedByCadence) };
}

/** Roll up patient completion for a section or whole packet. Falls back to
 *  clinician task status only when no task in the set has a patient log. */
export function aggregatePatientProgress(tasks: HomeworkTask[]): {
  done: number;
  total: number;
  fromPatientLog: boolean;
} {
  const parts = tasks
    .map(patientCompletion)
    .filter((p): p is { done: number; total: number } => p !== null);

  if (parts.length > 0) {
    return {
      done: parts.reduce((s, p) => s + p.done, 0),
      total: parts.reduce((s, p) => s + p.total, 0),
      fromPatientLog: true,
    };
  }

  return {
    done: tasks.filter((t) => t.status === "done").length,
    total: tasks.length,
    fromPatientLog: false,
  };
}

export function formatProgressRatio(done: number, total: number): string {
  if (total <= 0) return "00/00";
  if (total < 100 && done < 100) {
    return `${String(done).padStart(2, "0")}/${String(total).padStart(2, "0")}`;
  }
  return `${done}/${total}`;
}

export function progressAriaLabel(
  done: number,
  total: number,
  fromPatientLog: boolean,
): string {
  if (fromPatientLog) {
    return `${done} of ${total} patient log entries completed`;
  }
  return `${done} of ${total} tasks marked done`;
}
