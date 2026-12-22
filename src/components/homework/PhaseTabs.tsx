import clsx from "clsx";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { Phase } from "@/types";

const tabs: { id: Phase; label: string; helper: string }[] = [
  { id: "create", label: "Create", helper: "Compose new homework" },
  { id: "evaluate", label: "Evaluate", helper: "Review outcomes" },
  { id: "iterate", label: "Iterate", helper: "Plan next version" },
];

export function PhaseTabs() {
  const phase = useDashboardStore((s) => s.phase);
  const setPhase = useDashboardStore((s) => s.setPhase);
  return (
    <div className="flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-widest">
      {tabs.map((t, i) => (
        <span key={t.id} className="flex items-center gap-1">
          <button
            onClick={() => setPhase(t.id)}
            title={t.helper}
            className={clsx(
              "px-1.5 py-1 transition",
              phase === t.id
                ? "text-ink font-semibold underline underline-offset-[6px] decoration-ink decoration-2"
                : "text-ink-3 hover:text-ink",
            )}
          >
            {t.label}
          </button>
          {i < tabs.length - 1 ? <span className="text-ink-4">/</span> : null}
        </span>
      ))}
    </div>
  );
}
