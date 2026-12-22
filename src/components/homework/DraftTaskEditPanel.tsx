import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import type { DraftTask } from "@/components/homework/HomeworkComposer";
import { DraftTaskButton } from "@/components/homework/DraftTaskButton";
import { Icon } from "@/components/ui/Icon";
import { categoryMeta, sectionOrder } from "@/lib/categories";
import { buildActionContext, logUserAction } from "@/lib/userActionLog";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { TaskCategory, TaskLoggingFormat } from "@/types";

interface DraftTaskEditPanelProps {
  task: DraftTask;
  onChange: (patch: Partial<DraftTask>) => void;
  onRemove: () => void;
  onClose: () => void;
}

function taskSnapshot(task: DraftTask): DraftTask {
  return { ...task };
}

function restoreTaskPatch(baseline: DraftTask): Partial<DraftTask> {
  return {
    title: baseline.title,
    category: baseline.category,
    detail: baseline.detail,
    frequency: baseline.frequency,
    expectedLogFormat: baseline.expectedLogFormat,
    learningMaterial: baseline.learningMaterial,
    explanation: baseline.explanation,
  };
}

export function DraftTaskEditPanel({
  task,
  onChange,
  onRemove,
  onClose,
}: DraftTaskEditPanelProps) {
  const meta = categoryMeta(task.category);
  const [applied, setApplied] = useState(false);
  const baselineRef = useRef(taskSnapshot(task));

  useEffect(() => {
    baselineRef.current = taskSnapshot(task);
    setApplied(false);
  }, [task.id]);

  const handleApply = () => {
    if (!task.title.trim()) return;
    setApplied(true);
    logUserAction(
      "iterate.draft_task.apply",
      { taskId: task.id, title: task.title.trim(), category: task.category },
      buildActionContext(useDashboardStore.getState()),
    );
  };

  const handleUndo = () => {
    onChange(restoreTaskPatch(baselineRef.current));
    setApplied(false);
    logUserAction(
      "iterate.draft_task.undo",
      { taskId: task.id },
      buildActionContext(useDashboardStore.getState()),
    );
  };

  const handleChange = (patch: Partial<DraftTask>) => {
    if (applied) setApplied(false);
    onChange(patch);
  };

  return (
    <div className="rounded-md border border-rule bg-paper-2/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CategoryGlyph category={task.category} size={20} emphasized />
          <span className="smallcaps-ink">Edit task · {meta.label}</span>
        </div>
        <div className="flex items-center gap-2">
          <DraftTaskButton
            task={task}
            onApply={(patch) => handleChange(patch)}
          />
          <button
            type="button"
            onClick={onRemove}
            className="btn-ghost text-[11px] text-ink-3 hover:text-ink"
            title="Remove task"
          >
            <Icon name="trash" size={12} className="mr-1" /> Remove
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="smallcaps">Title</label>
          <input
            value={task.title}
            onChange={(e) => handleChange({ title: e.target.value })}
            placeholder="Task title"
            className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1.5 font-serif text-[16px] text-ink placeholder:text-ink-3 outline-none focus:border-ink"
          />
        </div>

        <div>
          <label className="smallcaps">Category</label>
          <select
            value={task.category}
            onChange={(e) =>
              handleChange({ category: e.target.value as TaskCategory })
            }
            className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1.5 font-mono text-[12px] uppercase tracking-wider text-ink outline-none focus:border-ink"
          >
            {sectionOrder.map((c) => (
              <option key={c} value={c}>
                {categoryMeta(c).label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="smallcaps">Detail (optional)</label>
          <textarea
            value={task.detail ?? ""}
            onChange={(e) => handleChange({ detail: e.target.value })}
            rows={2}
            placeholder="Dose, schedule, target, location…"
            className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1.5 font-serif text-[14px] italic leading-relaxed text-ink-2 placeholder:text-ink-3 outline-none focus:border-ink"
          />
        </div>

        <div>
          <label className="smallcaps">Task frequency (optional)</label>
          <input
            value={task.frequency ?? ""}
            onChange={(e) => handleChange({ frequency: e.target.value })}
            placeholder="daily, weekly, daily after breakfast, once, twice..."
            className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1.5 font-mono text-[12px] uppercase tracking-wider text-ink outline-none focus:border-ink"
          />
          <p className="mt-1 font-serif text-[12px] italic text-ink-3">
            How often the patient should complete this task.
          </p>
        </div>

        <div>
          <label className="smallcaps">Expected logging format</label>
          <select
            value={task.expectedLogFormat ?? "checkbox"}
            onChange={(e) =>
              handleChange({ expectedLogFormat: e.target.value as TaskLoggingFormat })
            }
            className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1.5 font-mono text-[12px] uppercase tracking-wider text-ink outline-none focus:border-ink"
          >
            <option value="numeric">Numeric</option>
            <option value="likert">Likert scale</option>
            <option value="checkbox">Checkbox</option>
            <option value="note">Notes</option>
          </select>
          <p className="mt-1 font-serif text-[12px] italic text-ink-3">
            Flexible notes are always allowed for this task.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label className="smallcaps">Learning material (optional)</label>
          <textarea
            value={task.learningMaterial ?? ""}
            onChange={(e) => handleChange({ learningMaterial: e.target.value })}
            rows={2}
            placeholder='For learn tasks, include source/title/url (e.g. "AAN Migraine Patient Guide - https://...").'
            className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1.5 font-serif text-[14px] leading-relaxed text-ink placeholder:text-ink-3 outline-none focus:border-ink"
          />
          <p className="mt-1 font-serif text-[12px] italic text-ink-3">
            Especially for education tasks; leave blank if not applicable.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label className="smallcaps">
            Why this task{" "}
            <span className="font-serif italic normal-case tracking-normal text-ink-3">
              (patient-facing explanation)
            </span>
          </label>
          <textarea
            value={task.explanation ?? ""}
            onChange={(e) => handleChange({ explanation: e.target.value })}
            rows={2}
            placeholder="In plain language, explain to the patient why this task matters for them."
            className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1.5 font-serif text-[14px] leading-relaxed text-ink placeholder:text-ink-3 outline-none focus:border-ink"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-rule pt-3">
        <button
          type="button"
          onClick={onClose}
          className="btn-ghost text-[11px]"
        >
          Cancel
        </button>
        {applied ? (
          <button
            type="button"
            data-track-action="iterate.draft_task.undo"
            onClick={handleUndo}
            className="btn-ghost inline-flex items-center gap-1 text-[11px]"
          >
            <Icon name="refresh" size={11} />
            Undo
          </button>
        ) : null}
        <button
          type="button"
          data-track-action="iterate.draft_task.apply"
          onClick={handleApply}
          disabled={!task.title.trim() || applied}
          className={clsx("btn-accent text-[11px]", applied && "opacity-60")}
        >
          Apply
        </button>
      </div>
    </div>
  );
}
