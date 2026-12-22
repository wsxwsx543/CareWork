import clsx from "clsx";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { ProgressTicks } from "@/components/ui/ProgressArc";
import { categoryMeta } from "@/lib/categories";
import {
  aggregatePatientProgress,
  formatProgressRatio,
  progressAriaLabel,
} from "@/lib/patientProgress";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { Homework, TaskCategory } from "@/types";

interface SectionSpineProps {
  homework: Homework;
  sections: { category: TaskCategory; tasks: Homework["tasks"] }[];
}

export function SectionSpine({ homework, sections }: SectionSpineProps) {
  const activeSectionCategory = useDashboardStore((s) => s.activeSectionCategory);
  const openSectionAndScroll = useDashboardStore((s) => s.openSectionAndScroll);

  return (
    <nav
      className="sticky top-4 flex w-[120px] shrink-0 flex-col gap-1 self-start"
      aria-label="Section navigation"
    >
      {sections.map(({ category, tasks }) => {
        const meta = categoryMeta(category);
        const { done, total, fromPatientLog } = aggregatePatientProgress(tasks);
        const active = activeSectionCategory === category;
        return (
          <button
            key={category}
            type="button"
            onClick={() => openSectionAndScroll(homework.id, category)}
            className={clsx(
              "group flex flex-col items-start gap-1 border-l-2 py-2 pl-2 pr-1 text-left transition",
              active ? "border-ink" : "border-transparent hover:border-rule-strong",
            )}
          >
            <span className="flex items-center gap-1.5">
              <CategoryGlyph category={category} size={18} emphasized={active} />
              <span className={clsx("smallcaps leading-tight", active && "text-ink")}>
                {meta.label.split(" ")[0]}
              </span>
            </span>
            <span className="font-mono text-[9px] tabular-nums text-ink-3">
              {formatProgressRatio(done, total)}
            </span>
            <ProgressTicks
              done={done}
              total={total}
              className="scale-90 origin-left"
              ariaLabel={progressAriaLabel(done, total, fromPatientLog)}
            />
          </button>
        );
      })}
    </nav>
  );
}
