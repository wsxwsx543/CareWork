import clsx from "clsx";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { RefChip } from "@/components/ai/RefChip";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { categoryMeta } from "@/lib/categories";
import { parseRefTag } from "@/lib/refs";
import type { SectionStatus } from "@/lib/evaluationBrief";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";
import { useIsCardUi } from "@/lib/uiDensity";
import type { TaskCategory } from "@/types";

const statusClassName: Record<SectionStatus, string> = {
  strong: "border-accent/40 bg-accent/15 text-[#244c2a]",
  mixed: "border-rule-strong bg-paper-2/80 text-ink-2",
  concern: "border-[#c08b78]/55 bg-[#f7e6dc] text-[#7a3220]",
};

const statusLabel: Record<SectionStatus, string> = {
  strong: "Strong",
  mixed: "Mixed",
  concern: "Concern",
};

export function EvaluationBriefCard() {
  const homework = useFocusedHomework();
  const briefs = useDashboardStore((s) => s.evaluationBriefs);
  const requestBrief = useDashboardStore((s) => s.requestEvaluationBrief);
  const openSectionAndScroll = useDashboardStore((s) => s.openSectionAndScroll);
  const setEvaluateReviewTaskId = useDashboardStore(
    (s) => s.setEvaluateReviewTaskId,
  );
  const isCard = useIsCardUi();
  const [open, setOpen] = useState(false);

  const slot = homework ? briefs[homework.id] : undefined;
  const brief = slot?.brief;

  const handleToggleOpen = () => {
    const willOpen = !open;
    setOpen(willOpen);
    if (!willOpen || !homework || slot?.loading) return;
    if (!slot?.brief) {
      void requestBrief(homework.id, slot?.error ? { force: true } : undefined);
    }
  };

  const sectionsByCategory = useMemo(() => {
    const map = new Map<TaskCategory, ReturnType<typeof Object.values>>();
    if (!homework) return map;
    for (const t of homework.tasks) {
      const arr = (map.get(t.category) ?? []) as never[];
      arr.push(t as never);
      map.set(t.category, arr);
    }
    return map;
  }, [homework]);

  if (!homework) return null;

  const onPillClick = (category: TaskCategory) => {
    if (isCard) {
      const firstInSection = homework.tasks.find(
        (t) => t.category === category,
      );
      if (firstInSection) {
        setEvaluateReviewTaskId(firstInSection.id);
      }
      return;
    }
    openSectionAndScroll(homework.id, category);
  };

  return (
    <section className="rounded-md border border-rule bg-paper-2/40 p-3">
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleToggleOpen}
          aria-expanded={open}
          title={
            open
              ? "Collapse the evaluation brief"
              : "Expand to generate the evaluation brief"
          }
          className="inline-flex flex-1 items-center gap-1.5 smallcaps-ink text-[#8a3b2b] hover:opacity-80"
        >
          <Icon name="ai" size={13} aria-hidden />
          <span>Evaluation brief</span>
          <Icon
            name="chevron-down"
            size={12}
            aria-hidden
            className={clsx(
              "ml-1 transition-transform duration-150 text-[#8a3b2b]/80",
              open ? "rotate-180" : "rotate-0",
            )}
          />
        </button>
        {open ? (
          <button
            type="button"
            onClick={() => void requestBrief(homework.id, { force: true })}
            disabled={slot?.loading}
            className="btn-ghost text-[10.5px]"
            title="Regenerate the evaluation brief"
          >
            <Icon name="refresh" size={11} className="mr-1" />
            {slot?.loading ? "Drafting…" : brief ? "Regenerate" : "Generate"}
          </button>
        ) : null}
      </header>

      {!open ? null : slot?.loading && !brief ? (
        <BriefSkeleton />
      ) : slot?.error ? (
        <Instruction className="mt-2 text-[#7a3220]">
          Couldn't reach the copilot: {slot.error}. Try regenerate.
        </Instruction>
      ) : !brief ? (
        <Instruction className="mt-2">
          The copilot will draft an evaluation brief in a moment.
        </Instruction>
      ) : (
        <div className="mt-2 space-y-3">
          {brief.headline ? (
            <p className="font-serif text-[13.5px] leading-snug text-ink">
              {brief.headline}
            </p>
          ) : null}

          {brief.sections.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {brief.sections.map((sv) => {
                const hasTasks = sectionsByCategory.has(sv.category);
                return (
                  <button
                    key={sv.category}
                    type="button"
                    disabled={!hasTasks}
                    onClick={() => onPillClick(sv.category)}
                    title={sv.confidenceNote ?? undefined}
                    className={clsx(
                      "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-wider transition",
                      statusClassName[sv.status],
                      "hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50",
                    )}
                  >
                    <CategoryGlyph category={sv.category} size={11} />
                    <span>{categoryMeta(sv.category).label}</span>
                    <span className="opacity-70">·</span>
                    <span>{statusLabel[sv.status]}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {brief.discussionTopics.length > 0 ? (
            <div>
              <div className="smallcaps">Discuss</div>
              <ul className="mt-1 space-y-1">
                {brief.discussionTopics.map((d, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span
                      aria-hidden
                      className="mt-1.5 inline-block h-1 w-1 shrink-0 rounded-full bg-ink-3"
                    />
                    <span className="font-serif text-[13px] leading-snug text-ink">
                      {d.text}
                      {d.refTag ? <RefMaybe tag={d.refTag} /> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {brief.taskOutcomeDrafts.length > 0 ? (
            <Instruction className="text-[11.5px]">
              {brief.taskOutcomeDrafts.length} outcome draft
              {brief.taskOutcomeDrafts.length === 1 ? "" : "s"} ready — accept or edit them on each task.
            </Instruction>
          ) : null}
        </div>
      )}
    </section>
  );
}

function RefMaybe({ tag }: { tag: string }) {
  const target = parseRefTag(tag);
  if (!target) return null;
  return (
    <>
      {" "}
      <RefChip target={target} />
    </>
  );
}

function BriefSkeleton() {
  return (
    <div className="mt-2 space-y-2 animate-pulse">
      <div className="h-3 w-3/4 rounded bg-rule" />
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <span key={i} className="h-4 w-20 rounded-full bg-rule" />
        ))}
      </div>
      <div className="space-y-1.5">
        <div className="h-2.5 w-full rounded bg-rule" />
        <div className="h-2.5 w-5/6 rounded bg-rule" />
      </div>
    </div>
  );
}
