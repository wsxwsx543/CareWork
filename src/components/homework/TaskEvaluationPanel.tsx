import clsx from "clsx";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MutableRefObject,
} from "react";
import { AiButton } from "@/components/ai/AiButton";
import {
  PatientResponseView,
  summarizeLog,
} from "@/components/homework/PatientResponseView";
import { Icon } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { useDragSource } from "@/lib/dragToAi";
import { taskRefId } from "@/lib/refs";
import type { Homework, HomeworkTask, TaskStatus } from "@/types";

const stateOptions: { id: TaskStatus; label: string }[] = [
  { id: "pending", label: "Not started" },
  { id: "in_progress", label: "Ongoing" },
  { id: "done", label: "Done" },
  { id: "skipped", label: "Skipped" },
];

export interface TaskEvaluationPanelHandle {
  saveCurrent: () => void;
}

interface TaskEvaluationPanelProps {
  homework: Homework;
  task: HomeworkTask;
  readOnly?: boolean;
  /** When true, task detail is omitted from the card strip and shown above
   *  patient response in the outcome grid (card-mode evaluate wizard). */
  hideDetail?: boolean;
  onTaskStatusChange?: (taskId: string, status: TaskStatus) => void;
  onTaskOutcomeChange?: (taskId: string, outcome: string) => void;
  /** When set, Save also runs this (e.g. advance to the next task in the wizard). */
  onAfterSave?: () => void;
  /** When false, Save is disabled on the last task with nothing to save. */
  canAdvanceAfterSave?: boolean;
}

/** Per-task evaluation surface: status, patient response, clinician notes.
 *  Used inside the homework section row when expanded, and inside the
 *  card-mode task review wizard. */
export const TaskEvaluationPanel = forwardRef<
  TaskEvaluationPanelHandle,
  TaskEvaluationPanelProps
>(function TaskEvaluationPanel(
  {
    homework,
    task,
    readOnly,
    hideDetail,
    onTaskStatusChange,
    onTaskOutcomeChange,
    onAfterSave,
    canAdvanceAfterSave = true,
  },
  ref,
) {
  const saveHandlerRef = useRef<(() => void) | null>(null);
  useImperativeHandle(ref, () => ({
    saveCurrent: () => saveHandlerRef.current?.(),
  }));
  // In "minimal" mode (wizard) the parent surface owns the task title, detail,
  // status, and "why this task" callout. The panel only renders the patient
  // response and clinician notes, each in its own bordered card.
  if (hideDetail) {
    return (
      <TaskOutcomeGrid
        homework={homework}
        task={task}
        readOnly={readOnly}
        hideDetail
        onTaskOutcomeChange={onTaskOutcomeChange}
        onAfterSave={onAfterSave}
        canAdvanceAfterSave={canAdvanceAfterSave}
        saveHandlerRef={saveHandlerRef}
      />
    );
  }

  return (
    <div className="leading-snug">
      {task.detail ? (
        <p className="mb-2 font-serif italic text-[12.5px] text-ink-3">{task.detail}</p>
      ) : null}
      <div className="mb-2 flex justify-end">
        <select
          disabled={readOnly}
          value={task.status}
          onChange={(e) =>
            onTaskStatusChange?.(task.id, e.target.value as TaskStatus)
          }
          className="border-0 border-b border-rule bg-transparent py-0.5 text-[11px] font-mono uppercase tracking-wider text-ink-2 outline-none focus:border-ink disabled:opacity-60"
        >
          {stateOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <TaskOutcomeGrid
        homework={homework}
        task={task}
        readOnly={readOnly}
        onTaskOutcomeChange={onTaskOutcomeChange}
        onAfterSave={onAfterSave}
        canAdvanceAfterSave={canAdvanceAfterSave}
        saveHandlerRef={saveHandlerRef}
      />
    </div>
  );
});

/** Build a compact text rollup of the patient log for AI prompts. */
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

function AutoResizeNoteField({
  value,
  onChange,
  onBlur,
  onKeyDown,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      onDragStart={(e) => e.stopPropagation()}
      className={className}
    />
  );
}

/** Small numbered marker used to sequence "read response, then leave notes"
 *  in the card-mode evaluate wizard. */
function StepBadge({ n }: { n: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-ink-3/20 font-mono text-[9.5px] font-semibold text-ink-2"
    >
      {n}
    </span>
  );
}

function TaskOutcomeGrid({
  homework,
  task,
  readOnly,
  hideDetail,
  onTaskOutcomeChange,
  onAfterSave,
  canAdvanceAfterSave = true,
  saveHandlerRef,
}: {
  homework: Homework;
  task: HomeworkTask;
  readOnly?: boolean;
  hideDetail?: boolean;
  onTaskOutcomeChange?: (taskId: string, outcome: string) => void;
  onAfterSave?: () => void;
  canAdvanceAfterSave?: boolean;
  saveHandlerRef?: MutableRefObject<(() => void) | null>;
}) {
  const hasLog = !!(task.log && task.log.length > 0);
  const dragExcerpt = hasLog
    ? `${task.patientResponse ?? ""} ${summarizeLog(task) ?? ""}`.trim()
    : task.patientResponse;
  const responseDrag = useDragSource(
    dragExcerpt
      ? {
          kind: "patient_response",
          id: task.id,
          label: `${task.title} — patient response`,
          excerpt: dragExcerpt,
        }
      : null,
  );
  const outcomeDrag = useDragSource(
    task.outcome
      ? {
          kind: "outcome",
          id: task.id,
          label: `${task.title} — clinician notes`,
          excerpt: task.outcome,
        }
      : null,
  );

  const promptResponse = describeLogForPrompt(task);
  const savedNote = task.outcome ?? "";
  const [note, setNote] = useState(savedNote);

  useEffect(() => {
    setNote(savedNote);
  }, [task.id, savedNote]);

  const noteDirty = note !== savedNote;

  const saveNote = () => {
    if (noteDirty) {
      onTaskOutcomeChange?.(task.id, note);
    }
  };

  const saveAndContinue = () => {
    saveNote();
    onAfterSave?.();
  };

  useEffect(() => {
    if (!saveHandlerRef) return;
    saveHandlerRef.current = saveNote;
    return () => {
      saveHandlerRef.current = null;
    };
  });

  const saveDisabled = onAfterSave
    ? !canAdvanceAfterSave && !noteDirty
    : !noteDirty;

  useEffect(() => {
    if (readOnly || !noteDirty) return;
    const id = window.setTimeout(() => {
      onTaskOutcomeChange?.(task.id, note);
    }, 700);
    return () => window.clearTimeout(id);
  }, [note, noteDirty, onTaskOutcomeChange, readOnly, task.id]);

  // In "minimal" mode (wizard), each column gets its own light card chrome and
  // the central rule divider is dropped — the cards themselves provide the
  // visual separation.
  const wrapperClass = hideDetail
    ? "grid grid-cols-1 gap-2 sm:grid-cols-[1.1fr_auto_1fr] sm:gap-x-2"
    : "grid grid-cols-1 gap-3 sm:grid-cols-[1.1fr_1px_1fr] sm:gap-x-4";
  const columnClass = hideDetail
    ? "rounded-md border border-rule bg-paper px-3 py-2.5 space-y-1.5"
    : "";

  return (
    <div className={hideDetail ? "space-y-3" : undefined}>
      <div className={wrapperClass}>
        <div
          {...responseDrag}
          className={clsx(
            columnClass,
            !!dragExcerpt && "cursor-grab active:cursor-grabbing",
          )}
        >
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 smallcaps">
            {hideDetail ? <StepBadge n={1} /> : null}
            Patient response
          </div>
          {hasLog || task.patientResponse ? (
            <span data-tour="ai-eval-summarize">
              <AiButton
                mode="summary"
                label="Summarize"
                title="Summarize the patient response & log"
                prompt={`Summarize the patient response for task "${task.title}" in 1 short bullet (≤16 words). Highlight adherence trend or notable swings. Data: ${promptResponse}.`}
              />
            </span>
          ) : null}
        </div>
        <PatientResponseView task={task} />
      </div>
      {hideDetail ? (
        <div
          aria-hidden
          className="flex items-center justify-center py-0.5 sm:h-full sm:py-0"
        >
          <Icon name="chevron-right" size={14} className="hidden shrink-0 text-ink-3 sm:block" />
          <Icon name="chevron-down" size={14} className="shrink-0 text-ink-3 sm:hidden" />
        </div>
      ) : (
        <div className="hidden sm:block w-px bg-rule" />
      )}
      <div
        {...outcomeDrag}
        className={clsx(
          columnClass,
          task.outcome && "cursor-grab active:cursor-grabbing",
        )}
      >
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 smallcaps">
            {hideDetail ? <StepBadge n={2} /> : null}
            Clinician notes
          </div>
          {!readOnly ? (
            <span data-tour="ai-eval-draft">
              <AiButton
                mode="assist"
                label="Draft"
                title="Draft clinician notes from patient response"
                prompt={`Draft short clinician notes (max 18 words) for task ${taskRefId(homework, task)} "${task.title}". Status: ${task.status}. Patient data: ${promptResponse}. Return only the note.`}
                onAccept={(v) => setNote(v)}
              />
            </span>
          ) : null}
        </div>
        {readOnly ? (
          <div className="font-serif text-[13px] text-ink whitespace-pre-wrap min-h-[1.25rem]">
            {savedNote || <span className="italic text-ink-3">—</span>}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-end gap-2">
              <AutoResizeNoteField
                value={note}
                onChange={setNote}
                onBlur={saveNote}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !saveDisabled) {
                    e.preventDefault();
                    saveAndContinue();
                  }
                }}
                placeholder="Add clinician notes…"
                className="min-w-0 flex-1 resize-none overflow-hidden border-0 border-b border-rule bg-transparent py-0.5 font-serif text-[13px] leading-snug text-ink outline-none focus:border-ink placeholder:text-ink-3"
              />
              <button
                type="button"
                data-track-action="eval.outcome.save"
                onClick={saveAndContinue}
                disabled={saveDisabled}
                className="btn-accent shrink-0 text-[11px]"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>
      </div>
      {hideDetail ? (
        <Instruction className="justify-center text-center text-[13.5px]">
          Read the patient's response, then leave your note
        </Instruction>
      ) : null}
    </div>
  );
}

