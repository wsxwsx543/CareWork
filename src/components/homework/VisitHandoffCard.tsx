import clsx from "clsx";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { RefChip } from "@/components/ai/RefChip";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import { categoryMeta } from "@/lib/categories";
import { parseRefTag, splitRefTags, taskRefId } from "@/lib/refs";
import type { CarryForwardVerb } from "@/lib/evaluationBrief";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { Homework } from "@/types";

type Tab = "talking" | "recap" | "carry";

const verbStyle: Record<CarryForwardVerb, string> = {
  keep: "border-accent/40 bg-accent/15 text-[#244c2a]",
  adjust: "border-rule-strong bg-paper-2/80 text-ink",
  drop: "border-[#c08b78]/55 bg-[#f7e6dc] text-[#7a3220]",
};

const verbLabel: Record<CarryForwardVerb, string> = {
  keep: "Keep",
  adjust: "Adjust",
  drop: "Drop",
};

interface VisitHandoffCardProps {
  homework: Homework;
}

export function VisitHandoffCard({ homework }: VisitHandoffCardProps) {
  const slot = useDashboardStore((s) => s.evaluationHandoffs[homework.id]);
  const request = useDashboardStore((s) => s.requestVisitHandoff);
  const seedIterate = useDashboardStore((s) => s.seedIterateFromHandoff);

  const [tab, setTab] = useState<Tab>("talking");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!slot || (!slot.handoff && !slot.loading && !slot.error)) {
      void request(homework.id);
    }
  }, [slot, homework.id, request]);

  const handoff = slot?.handoff;
  const loading = !!slot?.loading;

  const planNext = () => {
    // seedIterateFromHandoff sets phase="iterate" + populates iterateDraftSeed;
    // the composer rail is already open (Evaluate auto-opened it).
    seedIterate(homework.id);
  };

  const copyRecap = () => {
    if (!handoff?.patientRecap) return;
    void navigator.clipboard.writeText(handoff.patientRecap).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <section className="rounded-md border-2 border-ink bg-paper-2/50 p-3">
      <header className="flex items-baseline justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 smallcaps-ink text-[#8a3b2b]">
          <Icon name="ai" size={13} />
          Visit handoff
        </span>
        <button
          type="button"
          onClick={() => void request(homework.id)}
          disabled={loading}
          className="btn-ghost text-[10.5px]"
          title="Regenerate the visit handoff"
        >
          <Icon name="refresh" size={11} className="mr-1" />
          {loading ? "Drafting…" : handoff ? "Regenerate" : "Generate"}
        </button>
      </header>

      {loading && !handoff ? (
        <Instruction className="mt-2">
          Synthesizing talking points and a carry-forward set…
        </Instruction>
      ) : slot?.error ? (
        <Instruction className="mt-2 text-[#7a3220]">
          Couldn't reach the copilot: {slot.error}.
        </Instruction>
      ) : !handoff ? (
        <Instruction className="mt-2">
          The copilot will assemble a visit-ready handoff.
        </Instruction>
      ) : (
        <>
          <div className="mt-2 flex gap-1">
            {(
              [
                ["talking", "Talking points"],
                ["recap", "Patient recap"],
                ["carry", "Carry forward"],
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={clsx(
                  "rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-widest transition",
                  tab === id
                    ? "border border-ink bg-paper text-ink"
                    : "border border-rule text-ink-3 hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-3">
            {tab === "talking" ? (
              <TalkingPointsList points={handoff.talkingPoints} />
            ) : tab === "recap" ? (
              <RecapBlock
                text={handoff.patientRecap}
                onCopy={copyRecap}
                copied={copied}
              />
            ) : (
              <CarryForwardList
                homework={homework}
                items={handoff.carryForward}
              />
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-rule pt-2">
            <Instruction className="text-[11px]">
              Plan next builds a refine draft from the carry-forward set.
            </Instruction>
            <button
              type="button"
              onClick={planNext}
              className="btn-accent"
            >
              Plan next
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function TalkingPointsList({ points }: { points: string[] }) {
  if (points.length === 0)
    return (
      <Instruction>
        No talking points returned. Try regenerating the handoff.
      </Instruction>
    );
  return (
    <ul className="space-y-1.5">
      {points.map((p, i) => (
        <li key={i} className="flex items-start gap-1.5">
          <span
            aria-hidden
            className="mt-1.5 inline-block h-1 w-1 shrink-0 rounded-full bg-ink-3"
          />
          <span className="font-sans text-[13px] leading-snug text-ink">
            {renderWithRefs(p)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function RecapBlock({
  text,
  onCopy,
  copied,
}: {
  text: string;
  onCopy: () => void;
  copied: boolean;
}) {
  return (
    <div>
      <p className="font-sans text-[13.5px] leading-relaxed text-ink whitespace-pre-wrap">
        {text || "—"}
      </p>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={onCopy}
          disabled={!text}
          className="btn-ghost text-[11px]"
        >
          <Icon name="clipboard" size={11} className="mr-1" />
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

function CarryForwardList({
  homework,
  items,
}: {
  homework: Homework;
  items: { taskId: string; verb: CarryForwardVerb; note?: string }[];
}) {
  if (items.length === 0)
    return (
      <Instruction>
        Carry-forward list is empty — regenerate or pick up tasks manually in Iterate.
      </Instruction>
    );
  return (
    <ul className="space-y-1.5">
      {items.map((it) => {
        const task = homework.tasks.find((t) => t.id === it.taskId);
        if (!task) return null;
        const ref = taskRefId(homework, task);
        return (
          <li
            key={it.taskId}
            className="rounded-sm border border-rule bg-paper px-2 py-1.5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <CategoryGlyph category={task.category} size={12} />
                <span className="font-sans text-[13px] font-medium text-ink truncate">
                  {task.title}
                </span>
              </span>
              <span
                className={clsx(
                  "shrink-0 rounded-full border px-1.5 py-px font-mono text-[10px] uppercase tracking-widest",
                  verbStyle[it.verb],
                )}
              >
                {verbLabel[it.verb]}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-widest text-ink-3">
                {ref} · {categoryMeta(task.category).label}
              </span>
              {it.note ? (
                <span className="font-sans italic text-[12px] text-ink-2">
                  {it.note}
                </span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function renderWithRefs(text: string) {
  const segs = splitRefTags(text);
  if (segs.length === 1 && segs[0].type === "text") return text;
  return segs.map((s, i) => {
    if (s.type === "text") return <span key={i}>{s.value}</span>;
    const t = parseRefTag(s.raw);
    if (!t) return <span key={i}>{s.raw}</span>;
    return <RefChip key={i} target={t} />;
  });
}
