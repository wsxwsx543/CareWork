import { Modal } from "@/components/ui/Modal";
import { TaskCard } from "@/components/homework/TaskCard";
import { iterationMeta } from "@/lib/iteration";
import { sectionOrder } from "@/lib/categories";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { Homework } from "@/types";

function shortDate(d?: string) {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return d;
  }
}

interface HomeworkPreviewModalProps {
  homeworkId: string;
}

export function HomeworkPreviewModal({ homeworkId }: HomeworkPreviewModalProps) {
  const closeModal = useDashboardStore((s) => s.closeModal);
  const homework = useDashboardStore((s) => s.homeworkById[homeworkId]);

  if (!homework) return null;

  return (
    <Modal
      open
      onClose={closeModal}
      title={`Homework No. ${String(homework.version).padStart(3, "0")}`}
      maxWidthClass="max-w-[920px]"
    >
      <HomeworkPreviewContent homework={homework} />
    </Modal>
  );
}

function HomeworkPreviewContent({ homework }: { homework: Homework }) {
  const itMeta = iterationMeta(homework.iterationType);
  const orderedTasks = sectionOrder.flatMap((c) =>
    homework.tasks.filter((t) => t.category === c),
  );

  return (
    <div className="space-y-5">
      <header className="space-y-2 border-b border-rule pb-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-wider text-ink-3">
          <span>{itMeta.label}</span>
          <span className="tabular-nums">issued {shortDate(homework.createdAt)}</span>
          <span className="tabular-nums">due {shortDate(homework.dueAt)}</span>
          <span>
            {homework.status === "active" ? "presently active" : "archived"}
          </span>
        </div>
        <h2 className="font-serif text-[24px] font-medium leading-tight text-ink">
          {homework.title}
        </h2>
        <p className="max-w-prose font-serif text-[14px] leading-snug text-ink-2">
          {homework.summary}
        </p>
        {homework.iterationNote ? (
          <p className="font-serif italic text-[13px] text-ink-3">
            — {homework.iterationNote}
          </p>
        ) : null}
      </header>

      {orderedTasks.length === 0 ? (
        <p className="font-serif italic text-[14px] text-ink-3">
          No tasks in this version.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {orderedTasks.map((t) => (
            <TaskCard key={t.id} task={t} readOnly />
          ))}
        </div>
      )}
    </div>
  );
}
