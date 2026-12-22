import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { AiButton } from "@/components/ai/AiButton";
import { Instruction } from "@/components/ui/Instruction";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { categoryMeta, sectionOrder } from "@/lib/categories";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { ComposerIntent } from "@/state/useDashboardStore";
import type {
  Homework,
  HomeworkTask,
  TaskCategory,
  TaskLoggingFormat,
} from "@/types";

function ComposerSaveFooter({
  dirty,
  onSave,
  saveLabel = "Save",
}: {
  dirty: boolean;
  onSave: () => void;
  saveLabel?: string;
}) {
  return (
    <div className="flex items-center justify-end gap-2 border-t border-rule pt-3">
      <button
        type="button"
        onClick={onSave}
        disabled={!dirty}
        className="btn-accent"
      >
        {saveLabel}
      </button>
    </div>
  );
}

interface InPlaceEditFormProps {
  homework: Homework;
  intent: ComposerIntent | null;
}

export function InPlaceEditForm({ homework, intent }: InPlaceEditFormProps) {
  if (!intent) {
    return <NoIntent homework={homework} />;
  }
  if (intent.kind === "packet") {
    return <PacketEditor homework={homework} />;
  }
  if (intent.kind === "section") {
    return (
      <SectionEditor
        homework={homework}
        category={(intent.category ?? sectionOrder[0]) as TaskCategory}
      />
    );
  }
  if (intent.kind === "task") {
    const task = homework.tasks.find((t) => t.id === intent.targetId);
    if (!task) return <NoIntent homework={homework} />;
    return <TaskEditor key={task.id} homework={homework} task={task} />;
  }
  if (intent.kind === "newTask") {
    return (
      <NewTaskEditor
        key={intent.nonce}
        homework={homework}
        category={(intent.category ?? sectionOrder[0]) as TaskCategory}
      />
    );
  }
  return null;
}

function NoIntent({ homework }: { homework: Homework }) {
  const openComposer = useDashboardStore((s) => s.openComposer);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="smallcaps">Editor</span>
        <AiButton
          mode="summary"
          label="Summarize patient"
          title="Three-bullet patient summary"
          prompt="In 3 short markdown bullets: (1) who this patient is clinically, (2) the key recent labs / meds context, (3) the one priority for the next visit. Plain text bullets, no greeting."
        />
      </div>
      <PacketEditor homework={homework} />
      <div className="border-t border-rule pt-3">
        <div className="smallcaps mb-2">Add a task</div>
        <div className="flex flex-wrap gap-1.5">
          {sectionOrder.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() =>
                openComposer({ kind: "newTask", category: c })
              }
              className="chip"
            >
              <CategoryGlyph category={c} size={14} /> {categoryMeta(c).label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PacketEditor({ homework }: { homework: Homework }) {
  const updatePacketHeader = useDashboardStore((s) => s.updatePacketHeader);

  const saved = useMemo(
    () => ({
      title: homework.title,
      summary: homework.summary,
      clinicianNote: homework.clinicianNote ?? "",
      dueAt: homework.dueAt,
    }),
    [
      homework.id,
      homework.title,
      homework.summary,
      homework.clinicianNote,
      homework.dueAt,
    ],
  );

  const [title, setTitle] = useState(saved.title);
  const [summary, setSummary] = useState(saved.summary);
  const [clinicianNote, setClinicianNote] = useState(saved.clinicianNote);
  const [dueAt, setDueAt] = useState(saved.dueAt);

  useEffect(() => {
    setTitle(saved.title);
    setSummary(saved.summary);
    setClinicianNote(saved.clinicianNote);
    setDueAt(saved.dueAt);
  }, [saved]);

  const dirty =
    title !== saved.title ||
    summary !== saved.summary ||
    clinicianNote !== saved.clinicianNote ||
    dueAt !== saved.dueAt;

  const save = () => {
    updatePacketHeader(homework.id, {
      title,
      summary,
      clinicianNote,
      dueAt,
    });
  };

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label className="smallcaps">Title</label>
          <AiButton
            mode="assist"
            label="Suggest"
            title="Suggest a stronger title"
            prompt="Suggest a stronger homework title (max 8 words, clinical, plain text only)."
            onAccept={(v) => setTitle(v)}
          />
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-serif text-[16px] text-ink outline-none focus:border-ink"
        />
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label className="smallcaps">Summary</label>
          <AiButton
            mode="assist"
            label="Tighten"
            title="Rewrite the summary"
            prompt="Rewrite the homework summary in 1–2 sentences. Keep clinical specifics."
            onAccept={(v) => setSummary(v)}
          />
        </div>
        <textarea
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          rows={2}
          className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1 font-serif text-[13.5px] text-ink-2 outline-none focus:border-ink"
        />
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label className="smallcaps">Clinician note</label>
          <AiButton
            mode="assist"
            label="Draft"
            title="Draft a clinician note"
            prompt="Draft a 1-sentence clinician cover note explaining the why of this homework (max 22 words)."
            onAccept={(v) => setClinicianNote(v)}
          />
        </div>
        <textarea
          value={clinicianNote}
          onChange={(e) => setClinicianNote(e.target.value)}
          rows={2}
          placeholder="Optional cover note…"
          className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1 font-serif italic text-[13.5px] text-ink-2 outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <div>
        <label className="smallcaps">Due</label>
        <input
          type="date"
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-mono text-[13px] tabular-nums text-ink outline-none focus:border-ink"
        />
      </div>
      <ComposerSaveFooter dirty={dirty} onSave={save} saveLabel="Save homework" />
    </div>
  );
}

function SectionEditor({
  homework,
  category,
}: {
  homework: Homework;
  category: TaskCategory;
}) {
  const setSectionNote = useDashboardStore((s) => s.setSectionNote);
  const openComposer = useDashboardStore((s) => s.openComposer);
  const meta = categoryMeta(category);
  const savedNote = homework.sectionNotes?.[category] ?? "";
  const [note, setNote] = useState(savedNote);

  useEffect(() => {
    setNote(savedNote);
  }, [homework.id, category, savedNote]);

  const noteDirty = note !== savedNote;
  const sectionTasks = useMemo(
    () => homework.tasks.filter((t) => t.category === category),
    [homework.tasks, category],
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <CategoryGlyph category={category} size={20} />
        <span className="smallcaps-ink">{meta.label}</span>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label className="smallcaps">Section note</label>
          <AiButton
            mode="assist"
            label="Draft"
            title="Draft section guidance"
            prompt={`Draft a short guidance line (max 20 words) for the ${meta.label} section. Address the patient. Return only the line.`}
            onAccept={(v) => setNote(v)}
          />
        </div>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="Optional guidance for the patient…"
          className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1 font-serif italic text-[13.5px] text-ink-2 outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <ComposerSaveFooter
        dirty={noteDirty}
        onSave={() => setSectionNote(homework.id, category, note)}
        saveLabel="Save section"
      />
      <div className="border-t border-rule pt-3">
        <div className="flex items-center justify-between">
          <span className="smallcaps">Tasks in section</span>
          <button
            type="button"
            onClick={() => openComposer({ kind: "newTask", category })}
            className="btn-ghost text-[11px]"
          >
            <Icon name="plus" size={11} className="mr-1" /> Add task
          </button>
        </div>
        <ul className="mt-2 space-y-1">
          {sectionTasks.length === 0 ? (
            <Instruction as="li">— no tasks in this section yet.</Instruction>
          ) : (
            sectionTasks.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between gap-2 border-b border-rule py-1.5"
              >
                <span className="truncate font-serif text-[13px] text-ink">
                  {t.title || (
                    <span className="italic text-ink-3">Untitled</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    openComposer({ kind: "task", targetId: t.id })
                  }
                  className="shrink-0 text-ink-3 hover:text-ink"
                >
                  <Icon name="edit" size={13} />
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

export function TaskEditor({
  homework,
  task,
}: {
  homework: Homework;
  task: HomeworkTask;
}) {
  const updateTaskInPlace = useDashboardStore((s) => s.updateTaskInPlace);
  const removeTaskInPlace = useDashboardStore((s) => s.removeTaskInPlace);
  const closeComposer = useDashboardStore((s) => s.closeComposer);
  const closeModal = useDashboardStore((s) => s.closeModal);
  const titleRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState(task.title);
  const [category, setCategory] = useState(task.category);
  const [detail, setDetail] = useState(task.detail ?? "");
  const [expectedLogFormat, setExpectedLogFormat] = useState<TaskLoggingFormat>(
    task.expectedLogFormat ?? "checkbox",
  );

  useEffect(() => {
    setTitle(task.title);
    setCategory(task.category);
    setDetail(task.detail ?? "");
    setExpectedLogFormat(task.expectedLogFormat ?? "checkbox");
  }, [task.id, task.title, task.category, task.detail, task.expectedLogFormat]);

  const dirty =
    title !== task.title ||
    category !== task.category ||
    detail !== (task.detail ?? "") ||
    expectedLogFormat !== (task.expectedLogFormat ?? "checkbox");

  const save = () => {
    updateTaskInPlace(homework.id, task.id, {
      title,
      category,
      detail: detail.trim() || undefined,
      expectedLogFormat,
    });
  };

  useEffect(() => {
    titleRef.current?.focus();
    titleRef.current?.select();
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CategoryGlyph category={category} size={18} />
          <span className="smallcaps-ink">{categoryMeta(category).label}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            removeTaskInPlace(homework.id, task.id);
            closeComposer();
            closeModal();
          }}
          className="btn-ghost text-[11px] text-ink-3 hover:text-ink"
          title="Remove task"
        >
          <Icon name="trash" size={12} className="mr-1" /> Remove
        </button>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label className="smallcaps">Title</label>
          <AiButton
            mode="assist"
            label="Suggest"
            title="Suggest a clearer task title"
            prompt={`Suggest a clearer task title (max 12 words, action-oriented) for a ${categoryMeta(task.category).label} task. Current draft: "${task.title}". Return only the title.`}
            onAccept={(v) => setTitle(v)}
          />
        </div>
        <input
          ref={titleRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && dirty) {
              e.preventDefault();
              save();
            }
          }}
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-serif text-[14.5px] text-ink outline-none focus:border-ink"
        />
      </div>
      <div>
        <label className="smallcaps">Category</label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as TaskCategory)}
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-mono text-[12px] uppercase tracking-wider text-ink outline-none focus:border-ink"
        >
          {sectionOrder.map((c) => (
            <option key={c} value={c}>
              {categoryMeta(c).label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="smallcaps">Expected logging format</label>
        <select
          value={expectedLogFormat}
          onChange={(e) =>
            setExpectedLogFormat(e.target.value as TaskLoggingFormat)
          }
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-mono text-[12px] uppercase tracking-wider text-ink outline-none focus:border-ink"
        >
          <option value="numeric">Numeric</option>
          <option value="likert">Likert scale</option>
          <option value="checkbox">Checkbox</option>
          <option value="note">Notes</option>
        </select>
        <Instruction className="mt-1">Flexible notes are always allowed.</Instruction>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label className="smallcaps">Detail (optional)</label>
          <AiButton
            mode="assist"
            label="Draft"
            title="Draft a detail line"
            prompt={`Draft a 1-sentence patient-facing detail (max 18 words) for the task "${title || task.title}". Return only the line.`}
            onAccept={(v) => setDetail(v)}
          />
        </div>
        <textarea
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          rows={2}
          placeholder="Add a clarifying detail…"
          className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1 font-serif italic text-[13px] text-ink-2 outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <ComposerSaveFooter dirty={dirty} onSave={save} saveLabel="Save task" />
    </div>
  );
}

export function NewTaskEditor({
  homework,
  category,
}: {
  homework: Homework;
  category: TaskCategory;
}) {
  const addTaskInPlace = useDashboardStore((s) => s.addTaskInPlace);
  const closeComposer = useDashboardStore((s) => s.closeComposer);
  const openComposer = useDashboardStore((s) => s.openComposer);

  const [title, setTitle] = useState("");
  const [cat, setCat] = useState<TaskCategory>(category);
  const [detail, setDetail] = useState("");
  const [expectedLogFormat, setExpectedLogFormat] =
    useState<TaskLoggingFormat>("checkbox");
  const titleRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const canAdd = title.trim().length > 0;

  const handleAdd = (continueAdding: boolean) => {
    if (!canAdd) return;
    const id = addTaskInPlace(homework.id, {
      title: title.trim(),
      category: cat,
      detail: detail.trim() || undefined,
      expectedLogFormat,
    });
    if (continueAdding) {
      setTitle("");
      setDetail("");
      titleRef.current?.focus();
    } else {
      openComposer({ kind: "task", targetId: id });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <CategoryGlyph category={cat} size={18} />
        <span className="smallcaps-ink">New task · {categoryMeta(cat).label}</span>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label className="smallcaps">Title</label>
          <AiButton
            mode="assist"
            label="Suggest"
            title="Suggest a clear, action-oriented task title"
            prompt={`Suggest a clear, action-oriented task title (max 12 words) for a ${categoryMeta(cat).label} task on this patient's homework. Return only the title.`}
            onAccept={(v) => setTitle(v)}
          />
        </div>
        <input
          ref={titleRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdd(e.shiftKey);
            }
          }}
          placeholder="What should the patient do?"
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-serif text-[14.5px] text-ink outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <div>
        <label className="smallcaps">Category</label>
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value as TaskCategory)}
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-mono text-[12px] uppercase tracking-wider text-ink outline-none focus:border-ink"
        >
          {sectionOrder.map((c) => (
            <option key={c} value={c}>
              {categoryMeta(c).label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="smallcaps">Expected logging format</label>
        <select
          value={expectedLogFormat}
          onChange={(e) =>
            setExpectedLogFormat(e.target.value as TaskLoggingFormat)
          }
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-mono text-[12px] uppercase tracking-wider text-ink outline-none focus:border-ink"
        >
          <option value="numeric">Numeric</option>
          <option value="likert">Likert scale</option>
          <option value="checkbox">Checkbox</option>
          <option value="note">Notes</option>
        </select>
        <Instruction className="mt-1">Flexible notes are always allowed.</Instruction>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label className="smallcaps">Detail (optional)</label>
          <AiButton
            mode="assist"
            label="Draft"
            title="Draft a clarifying detail line"
            prompt={`Draft a 1-sentence patient-facing detail (max 18 words) for the task ${title ? `"${title}"` : `(no title yet)`} in the ${categoryMeta(cat).label} section. Return only the line.`}
            onAccept={(v) => setDetail(v)}
          />
        </div>
        <textarea
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          rows={2}
          placeholder="Add a clarifying detail…"
          className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1 font-serif italic text-[13px] text-ink-2 outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-rule pt-3">
        <button
          type="button"
          onClick={() => closeComposer()}
          className="btn-ghost"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => handleAdd(true)}
          disabled={!canAdd}
          className="btn-outline"
        >
          Add & new
        </button>
        <button
          type="button"
          onClick={() => handleAdd(false)}
          disabled={!canAdd}
          className={clsx("btn-accent")}
        >
          Add task
        </button>
      </div>
    </div>
  );
}
