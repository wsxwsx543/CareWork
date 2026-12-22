import { useMemo } from "react";
import clsx from "clsx";
import type { HomeworkTask, PatientLogEntry, TaskLoggingFormat } from "@/types";
import { inferLoggingCadence } from "@/lib/taskLogging";

interface PatientResponseViewProps {
  task: HomeworkTask;
  /** Render a tight one-line summary chip instead of the full visualization
   *  (used inside the collapsed task row). */
  compact?: boolean;
}

type LogShape = "check" | "scale" | "value" | "note" | "mixed" | "empty";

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

function classifyLog(log: PatientLogEntry[] | undefined): LogShape {
  if (!log || log.length === 0) return "empty";
  const kinds = new Set(log.map((e) => e.kind));
  if (kinds.size === 1) {
    return Array.from(kinds)[0] as LogShape;
  }
  return "mixed";
}

function normalizeLogForShape(
  log: PatientLogEntry[] | undefined,
  shape: LogShape,
): PatientLogEntry[] {
  if (!log) return [];
  if (shape === "mixed" || shape === "empty") return log;
  return log.filter((e) => e.kind === shape);
}

function shortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function longDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

/** "11/14 days" or "avg 3 · range 1–5" or "5 entries" — for the row chip. */
export function summarizeLog(task: HomeworkTask): string | null {
  const { log } = task;
  const expected = expectedShapeForFormat(task.expectedLogFormat);
  if (!log || log.length === 0) return null;
  const shape = expected ?? classifyLog(log);
  const relevant = normalizeLogForShape(log, shape);
  if (relevant.length === 0) return `${log.length} entries`;
  if (shape === "check") {
    const done = relevant.filter((e) => e.done === true).length;
    const cadence = inferLoggingCadence(task);
    return `${done}/${relevant.length} logs · ${cadence.label}`;
  }
  if (shape === "scale") {
    const values = relevant
      .map((e) => e.value)
      .filter((v): v is number => typeof v === "number");
    if (values.length === 0) return `${relevant.length} entries`;
    const avg =
      Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
    const min = Math.min(...values);
    const max = Math.max(...values);
    if (min === max) return `${relevant.length} × ${avg}`;
    return `avg ${avg} · ${min}–${max}`;
  }
  if (shape === "value") {
    const cadence = inferLoggingCadence(task);
    return `${relevant.length} reading${relevant.length === 1 ? "" : "s"} · ${cadence.label}`;
  }
  const cadence = inferLoggingCadence(task);
  return `${relevant.length} ${relevant.length === 1 ? "entry" : "entries"} · ${cadence.label}`;
}

export function PatientResponseView({ task, compact }: PatientResponseViewProps) {
  const log = task.log;
  const shape = useMemo(() => {
    const expected = expectedShapeForFormat(task.expectedLogFormat);
    const observed = classifyLog(log);
    if (!expected) return observed;
    if (observed === "empty") return expected;
    if (observed === "mixed") return expected;
    return expected;
  }, [log, task.expectedLogFormat]);
  const normalizedLog = useMemo(
    () => normalizeLogForShape(log, shape),
    [log, shape],
  );

  if (compact) {
    const s = summarizeLog(task);
    return s ? <span>{s}</span> : null;
  }

  if (!normalizedLog || normalizedLog.length === 0) {
    if (task.patientResponse) {
      return (
        <p className="font-serif text-[13px] text-ink whitespace-pre-wrap">
          {task.patientResponse}
        </p>
      );
    }
    return <p className="font-serif italic text-[13px] text-ink-3">No response yet.</p>;
  }

  return (
    <div className="space-y-2">
      {task.patientResponse ? (
        <p className="border-l-2 border-rule-strong pl-2 font-serif italic text-[12.5px] text-ink-2">
          {task.patientResponse}
        </p>
      ) : null}
      {shape === "check" ? <CheckLog log={normalizedLog} /> : null}
      {shape === "scale" ? <ScaleLog log={normalizedLog} /> : null}
      {shape === "value" ? <ValueLog log={normalizedLog} /> : null}
      {shape === "note" ? <NoteLog log={normalizedLog} /> : null}
      {shape === "mixed" ? <MixedLog log={normalizedLog} /> : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Daily adherence — heatmap of cells, one per dated entry.                   */
/* -------------------------------------------------------------------------- */

function CheckLog({ log }: { log: PatientLogEntry[] }) {
  const sorted = [...log].sort((a, b) => a.at.localeCompare(b.at));
  const done = sorted.filter((e) => e.done === true).length;
  const missed = sorted.filter((e) => e.done === false).length;
  const adherence = sorted.length > 0 ? Math.round((done / sorted.length) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
          {sorted.length}-day log
        </span>
        <span className="font-mono text-[11px] tabular-nums text-ink-2">
          {done}/{sorted.length} done
          <span className="ml-1.5 text-ink-3">· {adherence}%</span>
          {missed > 0 ? (
            <span className="ml-1.5 text-ink-3">· {missed} missed</span>
          ) : null}
        </span>
      </div>
      <div className="flex flex-wrap gap-[3px]">
        {sorted.map((e, i) => (
          <CheckCell key={`${e.at}_${i}`} entry={e} />
        ))}
      </div>
      <div className="mt-1.5 flex items-center justify-between font-mono text-[9.5px] uppercase tracking-wider text-ink-3">
        <span>{shortDate(sorted[0]?.at ?? "")}</span>
        <Legend items={["done", "missed", "no data"]} variant="check" />
        <span>{shortDate(sorted[sorted.length - 1]?.at ?? "")}</span>
      </div>
    </div>
  );
}

function CheckCell({ entry }: { entry: PatientLogEntry }) {
  const isDone = entry.done === true;
  const isMissed = entry.done === false;
  const title =
    `${longDate(entry.at)} — ${isDone ? "done" : isMissed ? "missed" : "no entry"}` +
    (entry.note ? ` · ${entry.note}` : "");
  return (
    <span
      title={title}
      className={clsx(
        "inline-block h-3 w-3 rounded-sm border",
        isDone && "border-accent/40 bg-accent",
        isMissed && "border-ink-3/40 bg-paper",
        !isDone &&
          !isMissed &&
          "border-rule bg-paper-2",
      )}
      style={
        isMissed
          ? {
              background:
                "repeating-linear-gradient(-45deg, transparent, transparent 1px, rgba(23,21,19,0.45) 1px, rgba(23,21,19,0.45) 2.5px)",
            }
          : undefined
      }
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Numeric scale — sparkbar with axis ticks.                                  */
/* -------------------------------------------------------------------------- */

function ScaleLog({ log }: { log: PatientLogEntry[] }) {
  const sorted = [...log]
    .filter((e) => typeof e.value === "number")
    .sort((a, b) => a.at.localeCompare(b.at));
  if (sorted.length === 0) return null;
  const max = sorted[0]?.max ?? 10;
  const values = sorted.map((e) => e.value as number);
  const avg =
    Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const first = values[0];
  const last = values[values.length - 1];
  const delta = last - first;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
          {sorted.length} ratings · 0–{max}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-ink-2">
          avg <span className="font-semibold">{avg}</span>
          <span className="ml-1.5 text-ink-3">
            · {lo}–{hi}
          </span>
          <span
            className={clsx(
              "ml-1.5",
              delta > 0 ? "text-[#8a3b2b]" : delta < 0 ? "text-accent" : "text-ink-3",
            )}
          >
            · {delta > 0 ? "+" : ""}
            {delta}
          </span>
        </span>
      </div>
      <div className="flex items-end gap-[3px] h-9 border-b border-rule">
        {sorted.map((e, i) => {
          const v = e.value as number;
          const pct = max > 0 ? Math.max(6, (v / max) * 100) : 0;
          return (
            <span
              key={`${e.at}_${i}`}
              title={`${longDate(e.at)} — ${v}/${max}${
                e.note ? ` · ${e.note}` : ""
              }`}
              className="flex-1 min-w-[6px] max-w-[14px] bg-accent/70 hover:bg-accent transition"
              style={{ height: `${pct}%` }}
            />
          );
        })}
      </div>
      <div className="mt-1.5 flex items-center justify-between font-mono text-[9.5px] uppercase tracking-wider text-ink-3">
        <span>{shortDate(sorted[0]?.at ?? "")}</span>
        <span className="hidden sm:inline">
          higher = {/* hint */}
          <span className="ml-1 text-ink-2">worse</span>
        </span>
        <span>{shortDate(sorted[sorted.length - 1]?.at ?? "")}</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Labeled values — table-style list (BP, steps, etc.)                        */
/* -------------------------------------------------------------------------- */

function ValueLog({ log }: { log: PatientLogEntry[] }) {
  const sorted = [...log].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
          {sorted.length} readings
        </span>
      </div>
      <ul className="divide-y divide-rule border-y border-rule">
        {sorted.map((e, i) => (
          <li
            key={`${e.at}_${i}`}
            className="flex items-baseline justify-between gap-3 py-1"
          >
            <span className="font-mono text-[10.5px] tabular-nums uppercase tracking-wider text-ink-3">
              {longDate(e.at)}
            </span>
            <span className="flex-1 font-mono text-[12.5px] tabular-nums text-ink">
              {e.display ?? (typeof e.value === "number" ? String(e.value) : "—")}
              {e.label ? (
                <span className="ml-1.5 font-sans text-[10.5px] uppercase tracking-wider text-ink-3">
                  {e.label}
                </span>
              ) : null}
            </span>
            {e.note ? (
              <span className="max-w-[60%] truncate font-serif italic text-[12px] text-ink-3">
                {e.note}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Free-form note timeline.                                                   */
/* -------------------------------------------------------------------------- */

function NoteLog({ log }: { log: PatientLogEntry[] }) {
  const sorted = [...log].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <ul className="space-y-1.5">
      {sorted.map((e, i) => (
        <li
          key={`${e.at}_${i}`}
          className="border-l-2 border-rule-strong pl-2 leading-snug"
        >
          <div className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
            {longDate(e.at)}
          </div>
          <div className="font-serif text-[13px] text-ink">{e.note}</div>
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */
/* Mixed log — group by date, render each entry inline.                       */
/* -------------------------------------------------------------------------- */

function MixedLog({ log }: { log: PatientLogEntry[] }) {
  const sorted = [...log].sort((a, b) => a.at.localeCompare(b.at));
  return (
    <ul className="space-y-1">
      {sorted.map((e, i) => (
        <li
          key={`${e.at}_${i}`}
          className="flex items-baseline gap-2 border-b border-rule py-0.5 last:border-b-0"
        >
          <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-ink-3">
            {longDate(e.at)}
          </span>
          <span className="min-w-0 flex-1 font-serif text-[13px] text-ink">
            {e.kind === "check"
              ? e.done
                ? "Done"
                : "Missed"
              : e.kind === "scale"
              ? `${e.value ?? "—"}/${e.max ?? 10}`
              : e.kind === "value"
              ? e.display ?? (typeof e.value === "number" ? String(e.value) : "—")
              : null}
            {e.note ? (
              <span className="ml-1.5 font-serif italic text-[12.5px] text-ink-3">
                {e.note}
              </span>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */
/* Small reusable legend strip for the check heatmap.                         */
/* -------------------------------------------------------------------------- */

function Legend({
  items,
  variant,
}: {
  items: string[];
  variant: "check";
}) {
  return (
    <span className="hidden sm:inline-flex items-center gap-2">
      {items.map((label) => {
        let swatchClass = "border-rule bg-paper-2";
        let swatchStyle: React.CSSProperties | undefined;
        if (variant === "check") {
          if (label === "done") swatchClass = "border-accent/40 bg-accent";
          else if (label === "missed") {
            swatchClass = "border-ink-3/40 bg-paper";
            swatchStyle = {
              background:
                "repeating-linear-gradient(-45deg, transparent, transparent 1px, rgba(23,21,19,0.45) 1px, rgba(23,21,19,0.45) 2.5px)",
            };
          }
        }
        return (
          <span key={label} className="inline-flex items-center gap-1">
            <span
              className={clsx("inline-block h-2 w-2 rounded-sm border", swatchClass)}
              style={swatchStyle}
            />
            {label}
          </span>
        );
      })}
    </span>
  );
}
