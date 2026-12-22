import { useEffect, useLayoutEffect, useRef, useState } from "react";
import clsx from "clsx";
import { AiButton } from "@/components/ai/AiButton";
import { Icon } from "@/components/ui/Icon";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import {
  PatientResponseView,
  summarizeLog,
} from "@/components/homework/PatientResponseView";
import { categoryMeta } from "@/lib/categories";
import { useDragSource } from "@/lib/dragToAi";
import { taskRefId } from "@/lib/refs";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";
import type { HomeworkTask, TaskStatus } from "@/types";

const stateOptions: { id: TaskStatus; label: string }[] = [
  { id: "pending", label: "Not started" },
  { id: "in_progress", label: "Ongoing" },
  { id: "done", label: "Done" },
  { id: "skipped", label: "Skipped" },
];

interface TaskDetailPanelProps {
  taskId: string;
  onClose: () => void;
  /** When true, omit outer card chrome (used inside an already-expanded grid cell). */
  embedded?: boolean;
}

function describeLogForPrompt(task: HomeworkTask): string {
  const { log } = task;
  if (!log || log.length === 0) return task.patientResponse ?? "(no response)";
  const summary = summarizeLog(task) ?? "";
  const recent = [...log]
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-8)
    .map((e) => {
      if (e.kind === "check") {
        return `${e.at}: ${e.done ? "done" : "missed"}${e.note ? ` (${e.note})` : ""}`;
      }
      if (e.kind === "scale") {
        return `${e.at}: ${e.value}/${e.max ?? 10}${e.note ? ` (${e.note})` : ""}`;
      }
      if (e.kind === "value") {
        return `${e.at}: ${e.display ?? e.value ?? ""}${
          e.label ? ` ${e.label}` : ""
        }${e.note ? ` (${e.note})` : ""}`;
      }
      return `${e.at}: ${e.note ?? ""}`;
    })
    .join("; ");
  const lead = task.patientResponse ? `${task.patientResponse}. ` : "";
  return `${lead}Log summary: ${summary}. Recent: ${recent}.`;
}

export function TaskDetailPanel({
  taskId,
  onClose,
  embedded = false,
}: TaskDetailPanelProps) {
  const homework = useFocusedHomework();
  const openModal = useDashboardStore((s) => s.openModal);
  const toggleTask = useDashboardStore((s) => s.toggleTask);
  const setTaskOutcome = useDashboardStore((s) => s.setTaskOutcome);
  const removeTaskInPlace = useDashboardStore((s) => s.removeTaskInPlace);
  const task = homework?.tasks.find((t) => t.id === taskId);

  const savedNote = task?.outcome ?? "";
  const [note, setNote] = useState(savedNote);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setNote(savedNote);
  }, [taskId, savedNote]);

  useLayoutEffect(() => {
    const el = noteRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [note]);

  const hasLog = !!(task?.log && task.log.length > 0);
  const dragExcerpt = task
    ? hasLog
      ? `${task.patientResponse ?? ""} ${summarizeLog(task) ?? ""}`.trim()
      : task.patientResponse
    : undefined;

  const taskHeaderDrag = useDragSource(
    homework && task
      ? {
          kind: "task",
          id: task.id,
          label: task.title,
          refTag: `[[t:${taskRefId(homework, task)}]]`,
          excerpt:
            task.detail ||
            dragExcerpt ||
            task.outcome ||
            undefined,
        }
      : null,
  );
  const responseDrag = useDragSource(
    dragExcerpt
      ? {
          kind: "patient_response",
          id: task!.id,
          label: `${task!.title} — patient response`,
          excerpt: dragExcerpt,
        }
      : null,
  );
  const outcomeDrag = useDragSource(
    task?.outcome
      ? {
          kind: "outcome",
          id: task.id,
          label: `${task.title} — clinician notes`,
          excerpt: task.outcome,
        }
      : null,
  );

  const readOnly = homework ? homework.status !== "active" : true;
  const noteDirty = task ? note !== savedNote : false;

  useEffect(() => {
    if (!homework || !task || readOnly || !noteDirty) return;
    const id = window.setTimeout(() => {
      setTaskOutcome(homework.id, task.id, note);
    }, 700);
    return () => window.clearTimeout(id);
  }, [homework, task, note, noteDirty, readOnly, setTaskOutcome]);

  if (!homework || !task) return null;
  const meta = categoryMeta(task.category);
  const promptResponse = describeLogForPrompt(task);
  const saveNote = () => setTaskOutcome(homework.id, task.id, note);

  return (
    <div
      className={clsx(
        "space-y-4",
        embedded
          ? "rounded-md border border-ink bg-paper p-4 shadow-[0_8px_24px_-16px_rgba(23,21,19,0.35)]"
          : undefined,
      )}
    >
      {/* ────────── 1. Identity ─ category, title, edit/close ────────── */}
      <header
        {...taskHeaderDrag}
        className={clsx(
          "flex items-start gap-3 border-b border-rule pb-3",
          "cursor-grab active:cursor-grabbing",
        )}
      >
        <CategoryGlyph category={task.category} size={28} emphasized />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="smallcaps-ink">{meta.label}</span>
            <span
              className={clsx(
                "inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider",
                task.status === "done"
                  ? "border-accent/40 bg-accent/15 text-[#244c2a]"
                  : task.status === "skipped"
                    ? "border-rule-strong bg-paper-2 text-ink-3"
                    : task.status === "in_progress"
                      ? "border-[#c08b78]/55 bg-[#f7e6dc] text-[#7a3220]"
                      : "border-rule bg-paper-2 text-ink-2",
              )}
            >
              {stateOptions.find((s) => s.id === task.status)?.label ?? task.status}
            </span>
          </div>
          <h2 className="mt-1 font-serif text-[22px] font-medium leading-tight text-ink">
            {task.title || (
              <span className="italic text-ink-3">Untitled task</span>
            )}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1" data-no-ai-send>
          {!readOnly ? (
            <button
              type="button"
              onClick={() => openModal({ kind: "taskEdit", taskId: task.id })}
              className="btn-ghost text-[11px]"
              title="Edit task"
            >
              <Icon name="edit" size={12} className="mr-1" /> Edit
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-ink-3 hover:text-ink"
            title="Close"
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      </header>

      {/* ────────── 2. Brief ─ status + detail + "why this task" ────────── */}
      <section
        className="rounded-md border border-rule bg-paper-2/40 px-3.5 py-3 space-y-3"
        aria-label="Task brief"
      >
        <div className="grid gap-3 sm:grid-cols-[180px_1fr] sm:items-start">
          <div className="space-y-1" data-no-ai-send>
            <div className="smallcaps">Status</div>
            <select
              disabled={readOnly}
              value={task.status}
              onChange={(e) =>
                toggleTask(homework.id, task.id, e.target.value as TaskStatus)
              }
              onDragStart={(e) => e.stopPropagation()}
              className="w-full border-0 border-b border-rule bg-transparent py-1 font-mono text-[12px] uppercase tracking-wider text-ink outline-none focus:border-ink disabled:opacity-60"
            >
              {stateOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {task.detail ? (
            <div>
              <div className="smallcaps">Detail</div>
              <p className="mt-1 font-serif italic text-[14px] leading-snug text-ink-2">
                {task.detail}
              </p>
            </div>
          ) : null}
        </div>

        {task.explanation ? (
          <div className="flex gap-3 rounded-md bg-paper py-2.5 pl-3 pr-3">
            <div
              className="w-2 shrink-0 self-stretch rounded-full bg-accent"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <div className="smallcaps-ink text-[#8a3b2b]">Why this task</div>
              <p className="mt-1 font-serif text-[14px] leading-snug text-ink">
                {task.explanation}
              </p>
            </div>
          </div>
        ) : null}
      </section>

      {/* ────────── 3. Patient response ────────── */}
      <section
        {...responseDrag}
        className={clsx(
          "rounded-md border border-rule bg-paper-2/40 px-3.5 py-3 space-y-3",
          dragExcerpt && "cursor-grab active:cursor-grabbing",
        )}
        aria-label="Patient response"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="smallcaps">Patient response</div>
          {hasLog || task.patientResponse ? (
            <AiButton
              mode="summary"
              label="Summarize"
              title="Summarize the patient response & log"
              prompt={`Summarize the patient response for task "${task.title}" in 1 short bullet (≤16 words). Highlight adherence trend or notable swings. Data: ${promptResponse}.`}
            />
          ) : null}
        </div>
        <PatientResponseView task={task} />
      </section>

      {/* ────────── 4. Clinician notes ────────── */}
      <section
        {...outcomeDrag}
        className={clsx(
          "space-y-2",
          task.outcome && "cursor-grab active:cursor-grabbing",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="smallcaps">Clinician notes</div>
          {!readOnly ? (
            <AiButton
              mode="assist"
              label="Draft"
              title="Draft clinician notes from patient response"
              prompt={`Draft short clinician notes (max 18 words) for task ${taskRefId(homework, task)} "${task.title}". Status: ${task.status}. Patient data: ${promptResponse}. Return only the note.`}
              onAccept={(v) => setNote(v)}
            />
          ) : null}
        </div>
        {readOnly ? (
          <div
            className={clsx(
              "font-serif text-[14px] text-ink whitespace-pre-wrap min-h-[1.5rem]",
              !savedNote && "italic text-ink-3",
            )}
          >
            {savedNote || "—"}
          </div>
        ) : (
          <>
            <textarea
              ref={noteRef}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => {
                if (noteDirty) saveNote();
              }}
              onDragStart={(e) => e.stopPropagation()}
              rows={1}
              placeholder="Add clinician notes…"
              className="w-full resize-none overflow-hidden rounded-md border border-rule bg-paper px-2.5 py-1.5 font-serif text-[14px] leading-snug text-ink outline-none focus:border-ink placeholder:text-ink-3"
            />
            <div className="flex justify-end" data-no-ai-send>
              <button
                type="button"
                data-track-action="eval.outcome.save"
                onClick={saveNote}
                disabled={!noteDirty}
                className="btn-accent text-[11px]"
              >
                Save notes
              </button>
            </div>
          </>
        )}
      </section>

      {/* ────────── 5. Footer ────────── */}
      {!readOnly ? (
        <footer className="flex items-center justify-between border-t border-rule pt-3" data-no-ai-send>
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Remove "${task.title}"?`)) {
                removeTaskInPlace(homework.id, task.id);
                onClose();
              }
            }}
            className="btn-ghost text-[11px] text-ink-3 hover:text-ink"
            title="Remove task"
          >
            <Icon name="trash" size={12} className="mr-1" /> Remove task
          </button>
          <button type="button" onClick={onClose} className="btn-primary">
            Done
          </button>
        </footer>
      ) : (
        <footer className="flex items-center justify-end border-t border-rule pt-3" data-no-ai-send>
          <button type="button" onClick={onClose} className="btn-outline">
            Close
          </button>
        </footer>
      )}
    </div>
  );
}
