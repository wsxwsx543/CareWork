import clsx from "clsx";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { DraftTaskCardGrid } from "@/components/homework/DraftTaskCardGrid";
import { Icon } from "@/components/ui/Icon";
import { useDragSource } from "@/lib/dragToAi";
import type { TaskCategory, TaskLoggingFormat } from "@/types";

export interface DraftTask {
  id: string;
  title: string;
  category: TaskCategory;
  frequency?: string;
  learningMaterial?: string;
  detail?: string;
  /** Patient-facing rationale: why this task matters. */
  explanation?: string;
  expectedLogFormat?: TaskLoggingFormat;
}

export interface ComposerValue {
  title: string;
  summary: string;
  clinicianNote?: string;
  dueAt: string;
  tasks: DraftTask[];
}

const categoryOptions: TaskCategory[] = [
  "medication",
  "lab",
  "exercise",
  "lifestyle",
  "self_report",
  "education",
  "follow_up",
  "imaging",
];

let counter = 100;
function nextId() {
  return `draft_${++counter}`;
}

export type ComposerTaskLayout = "list" | "cards";

interface HomeworkComposerProps {
  value: ComposerValue;
  onChange: (next: ComposerValue) => void;
  showClinicianNote?: boolean;
  titlePlaceholder?: string;
  taskLayout?: ComposerTaskLayout;
  readOnly?: boolean;
}

export function HomeworkComposer({
  value,
  onChange,
  showClinicianNote,
  titlePlaceholder,
  taskLayout = "list",
  readOnly = false,
}: HomeworkComposerProps) {
  const set = (patch: Partial<ComposerValue>) => onChange({ ...value, ...patch });

  const addTask = () =>
    set({
      tasks: [
        ...value.tasks,
        {
          id: nextId(),
          title: "",
          category: "self_report",
          frequency: "",
          learningMaterial: "",
          expectedLogFormat: "likert",
        },
      ],
    });
  const removeTask = (id: string) =>
    set({ tasks: value.tasks.filter((t) => t.id !== id) });
  const updateTask = (id: string, patch: Partial<DraftTask>) =>
    set({ tasks: value.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) });

  const inputClass = readOnly
    ? "pointer-events-none text-ink-2"
    : "outline-none focus:border-ink";

  const titleDrag = useDragSource(
    readOnly
      ? null
      : {
          kind: "packet",
          id: "composer-packet",
          label: value.title.trim() || "Homework title",
          excerpt: value.summary,
        },
  );
  const summaryDrag = useDragSource(
    readOnly
      ? null
      : {
          kind: "packet_summary",
          id: "composer-summary",
          label: value.summary.trim() || "Homework summary",
          excerpt: value.title,
        },
  );
  const clinicianDrag = useDragSource(
    readOnly || !showClinicianNote
      ? null
      : {
          kind: "clinician_note",
          id: "composer-clinician-note",
          label: "Clinician note",
          excerpt: value.clinicianNote,
        },
  );

  return (
    <div className="space-y-5">
      <div
        {...titleDrag}
        className={clsx(titleDrag.draggable && "cursor-grab active:cursor-grabbing")}
      >
        <label className="smallcaps">Title</label>
        <input
          readOnly={readOnly}
          value={value.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder={titlePlaceholder ?? "e.g. Levodopa titration & sleep tracking"}
          className={`mt-1 w-full border-0 border-b border-rule bg-transparent py-1.5 font-serif text-[18px] text-ink placeholder:text-ink-3 ${inputClass}`}
        />
      </div>

      <div
        {...summaryDrag}
        className={clsx(summaryDrag.draggable && "cursor-grab active:cursor-grabbing")}
      >
        <label className="smallcaps">Summary</label>
        <textarea
          readOnly={readOnly}
          value={value.summary}
          onChange={(e) => set({ summary: e.target.value })}
          rows={2}
          placeholder="What is the patient trying to accomplish between visits?"
          className={`mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1.5 font-serif text-[14px] leading-relaxed text-ink placeholder:text-ink-3 ${inputClass}`}
        />
      </div>

      {showClinicianNote ? (
        <div
          {...clinicianDrag}
          className={clsx(
            clinicianDrag.draggable && "cursor-grab active:cursor-grabbing",
          )}
        >
          <label className="smallcaps">
            Why this homework{" "}
            <span className="font-serif italic normal-case tracking-normal text-ink-3">
              (printed on the cover)
            </span>
          </label>
          <textarea
            readOnly={readOnly}
            value={value.clinicianNote ?? ""}
            onChange={(e) => set({ clinicianNote: e.target.value })}
            rows={2}
            placeholder="One or two sentences of rationale for the patient."
            className={`mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1.5 font-serif italic text-[14px] leading-relaxed text-ink placeholder:text-ink-3 ${inputClass}`}
          />
        </div>
      ) : null}

      <div>
        <label className="smallcaps">Due date</label>
        <input
          type="date"
          readOnly={readOnly}
          value={value.dueAt}
          onChange={(e) => set({ dueAt: e.target.value })}
          className={`mt-1 w-full max-w-[220px] border-0 border-b border-rule bg-transparent py-1.5 font-mono text-[13px] text-ink ${inputClass}`}
        />
      </div>

      <div>
        <div className="flex items-center justify-between gap-3">
          <span className="smallcaps">Tasks</span>
          {!readOnly && taskLayout === "list" ? (
            <button
              type="button"
              onClick={addTask}
              className="btn-ghost smallcaps-ink"
            >
              <Icon name="plus" size={12} /> Add
            </button>
          ) : null}
        </div>
        {taskLayout === "cards" ? (
          <div className="mt-3">
            <DraftTaskCardGrid
              tasks={value.tasks}
              onUpdate={(id, patch) => updateTask(id, patch)}
              onRemove={removeTask}
              onAdd={addTask}
              readOnly={readOnly}
            />
          </div>
        ) : (
          <ol className="mt-2">
            {value.tasks.map((t, i) => (
              <ComposerTaskRow
                key={t.id}
                task={t}
                index={i}
                readOnly={readOnly}
                onUpdate={(patch) => updateTask(t.id, patch)}
                onRemove={() => removeTask(t.id)}
              />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function ComposerTaskRow({
  task,
  index,
  readOnly,
  onUpdate,
  onRemove,
}: {
  task: DraftTask;
  index: number;
  readOnly: boolean;
  onUpdate: (patch: Partial<DraftTask>) => void;
  onRemove: () => void;
}) {
  const drag = useDragSource({
    kind: "task",
    id: task.id,
    label: task.title.trim() || "Draft task",
    excerpt: [task.detail, task.frequency].filter(Boolean).join(" · "),
  });

  return (
    <li
      {...drag}
      className={clsx(
        "grid items-start gap-x-3 border-b border-rule py-2.5",
        readOnly ? "grid-cols-[28px_28px_1fr]" : "grid-cols-[28px_28px_1fr_auto]",
        drag.draggable && "cursor-grab active:cursor-grabbing",
      )}
    >
      <span className="pt-1.5 font-mono text-[11px] tabular-nums text-ink-3">
        {String(index + 1).padStart(2, "0")}.
      </span>
      <div className="pt-1">
        <CategoryGlyph category={task.category} size={20} />
      </div>
      <div className="min-w-0 space-y-1.5">
        {readOnly ? (
          <>
            <p className="py-0.5 font-serif text-[14px] text-ink">{task.title}</p>
            {task.detail?.trim() ? (
              <p className="font-serif italic text-[12.5px] text-ink-2">
                {task.detail}
              </p>
            ) : null}
            {task.frequency?.trim() ? (
              <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
                Frequency: {task.frequency}
              </p>
            ) : null}
            {task.learningMaterial?.trim() ? (
              <p className="font-serif text-[12px] text-ink-2">
                Learn: {task.learningMaterial}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <input
              value={task.title}
              onChange={(e) => onUpdate({ title: e.target.value })}
              placeholder="Task title"
              className="w-full border-0 bg-transparent py-0.5 font-serif text-[14px] text-ink placeholder:text-ink-3 outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={task.category}
                onChange={(e) =>
                  onUpdate({ category: e.target.value as TaskCategory })
                }
                className="border-0 border-b border-rule bg-transparent py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-ink-2 outline-none focus:border-ink"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c.replace("_", " ")}
                  </option>
                ))}
              </select>
              <input
                value={task.detail ?? ""}
                onChange={(e) => onUpdate({ detail: e.target.value })}
                placeholder="Optional detail (dose, schedule, target…)"
                className="flex-1 min-w-[120px] border-0 bg-transparent py-0.5 font-serif italic text-[12.5px] text-ink-2 placeholder:text-ink-3 outline-none"
              />
              <input
                value={task.frequency ?? ""}
                onChange={(e) => onUpdate({ frequency: e.target.value })}
                placeholder="Frequency (e.g. daily, weekly)"
                className="min-w-[170px] border-0 border-b border-rule bg-transparent py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-ink-2 placeholder:text-ink-3 outline-none focus:border-ink"
              />
              <input
                value={task.learningMaterial ?? ""}
                onChange={(e) => onUpdate({ learningMaterial: e.target.value })}
                placeholder="Learning material (for learn tasks)"
                className="min-w-[190px] border-0 border-b border-rule bg-transparent py-0.5 font-serif text-[12.5px] text-ink-2 placeholder:text-ink-3 outline-none focus:border-ink"
              />
              <select
                value={task.expectedLogFormat ?? "checkbox"}
                onChange={(e) =>
                  onUpdate({
                    expectedLogFormat: e.target.value as TaskLoggingFormat,
                  })
                }
                className="border-0 border-b border-rule bg-transparent py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-ink-2 outline-none focus:border-ink"
              >
                <option value="numeric">Numeric</option>
                <option value="likert">Likert</option>
                <option value="checkbox">Checkbox</option>
                <option value="note">Notes</option>
              </select>
            </div>
          </>
        )}
      </div>
      {!readOnly ? (
        <button
          type="button"
          onClick={onRemove}
          className="mt-1 text-ink-3 hover:text-ink"
          title="Remove task"
        >
          <Icon name="x" size={13} />
        </button>
      ) : null}
    </li>
  );
}
