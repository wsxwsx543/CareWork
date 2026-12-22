import clsx from "clsx";
import { orderedTasks, refLabel, taskRefId } from "@/lib/refs";
import { useDashboardStore, useFocusedHomework } from "@/state/useDashboardStore";
import type { RefTarget, TaskCategory } from "@/types";

interface RefChipProps {
  target: RefTarget;
}

export function RefChip({ target }: RefChipProps) {
  const homework = useFocusedHomework();
  const setHighlightedRef = useDashboardStore((s) => s.setHighlightedRef);
  const openSectionAndScroll = useDashboardStore((s) => s.openSectionAndScroll);
  const label = refLabel(target, homework);

  const handleEnter = () => {
    setHighlightedRef(target);
    if (!homework) return;
    if (target.kind === "section") {
      openSectionAndScroll(homework.id, target.id as TaskCategory);
      return;
    }
    const ordered = orderedTasks(homework);
    const task = ordered.find((t) => taskRefId(homework, t) === target.id);
    if (task) {
      openSectionAndScroll(homework.id, task.category, target.id);
    }
  };

  return (
    <span
      role="button"
      tabIndex={0}
      onMouseEnter={handleEnter}
      onMouseLeave={() => setHighlightedRef(null)}
      onFocus={handleEnter}
      onBlur={() => setHighlightedRef(null)}
      className={clsx(
        "cursor-default font-sans italic text-ink underline decoration-rule-strong underline-offset-2",
        "hover:decoration-ink hover:text-accent",
      )}
    >
      {label}
    </span>
  );
}
