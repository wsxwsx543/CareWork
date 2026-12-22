import clsx from "clsx";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import type { DraftTask } from "@/components/homework/HomeworkComposer";
import { Icon } from "@/components/ui/Icon";
import { categoryMeta } from "@/lib/categories";
import { useDragSource } from "@/lib/dragToAi";

interface DraftTaskCardProps {
  task: DraftTask;
  selected?: boolean;
  onSelect?: () => void;
  readOnly?: boolean;
  className?: string;
}

/** Compact task preview — click to expand the field editor below the row. */
export function DraftTaskCard({
  task,
  selected,
  onSelect,
  readOnly = false,
  className,
}: DraftTaskCardProps) {
  const meta = categoryMeta(task.category);
  const drag = useDragSource({
    kind: "task",
    id: task.id,
    label: task.title.trim() || "Draft task",
    excerpt: [task.detail, task.frequency].filter(Boolean).join(" · "),
  });

  const content = (
    <>
      <div className="flex items-center gap-2">
        <CategoryGlyph category={task.category} size={20} />
        <span className="smallcaps-ink truncate">{meta.label}</span>
        {!readOnly ? (
          <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-3">
            {selected ? "Editing" : "Draft"}
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1">
        <h3 className="font-serif text-[19px] leading-snug text-ink">
          {task.title.trim() ? (
            task.title
          ) : (
            <span className="italic text-ink-3">Untitled task</span>
          )}
        </h3>
      </div>

      {!readOnly ? (
        <div className="flex items-center justify-between border-t border-rule pt-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
            Click to edit
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-3 opacity-0 transition group-hover:opacity-100">
            <Icon name="edit" size={12} /> Edit
          </span>
        </div>
      ) : null}
    </>
  );

  if (readOnly) {
    return (
      <div
        {...drag}
        className={clsx(
          "relative flex h-[160px] w-full flex-col items-stretch gap-3 rounded-md border border-rule bg-paper p-4 text-left",
          drag.draggable && "cursor-grab active:cursor-grabbing",
          className,
        )}
      >
        {content}
      </div>
    );
  }

  return (
    <div
      {...drag}
      className={clsx(
        drag.draggable && "cursor-grab active:cursor-grabbing",
        className,
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className={clsx(
          "group relative flex h-[160px] w-full flex-col items-stretch gap-3 rounded-md border bg-paper p-4 text-left transition",
          selected
            ? "border-ink shadow-[0_8px_24px_-16px_rgba(23,21,19,0.35)]"
            : "border-rule hover:border-ink hover:shadow-[0_8px_24px_-16px_rgba(23,21,19,0.35)]",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/50",
        )}
      >
        {content}
      </button>
    </div>
  );
}

export function AddDraftTaskCard({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[160px] w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-rule-strong bg-paper-2/40 p-4 text-ink-3 transition hover:border-ink hover:bg-paper-2/70 hover:text-ink"
    >
      <Icon name="plus" size={18} />
      <span className="font-mono text-[10.5px] uppercase tracking-wider">
        Add task
      </span>
    </button>
  );
}
