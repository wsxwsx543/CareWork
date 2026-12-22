import { useState } from "react";
import { Instruction } from "@/components/ui/Instruction";
import {
  useDashboardStore,
  useFocusedHomework,
  useSelectedPatient,
} from "@/state/useDashboardStore";

export function EvaluatePanel() {
  const homework = useFocusedHomework();
  const patient = useSelectedPatient();
  const setPhase = useDashboardStore((s) => s.setPhase);
  const [readyToEvaluate, setReadyToEvaluate] = useState(false);

  if (!homework) {
    return (
      <div className="flex h-full items-center justify-center border-y border-rule p-6">
        <Instruction className="justify-center text-center text-[13.5px]">
          Select a homework to evaluate, or assign one first.
        </Instruction>
      </div>
    );
  }

  const isActive = homework.status === "active";
  const total = homework.tasks.length;
  const done = homework.tasks.filter((t) => t.status === "done").length;
  const withOutcome = homework.tasks.filter((t) => (t.outcome ?? "").trim().length > 0).length;

  return (
    <div className="flex h-full flex-col">
      <header className="pb-4">
        <div className="smallcaps">Phase · Evaluate</div>
        <Instruction className="mt-2 text-[13.5px] text-ink-2">
          Record outcomes in the homework on the left — unfold a section to view patient logs and capture your notes.
        </Instruction>
      </header>

      <div className="grid grid-cols-3 gap-4 border-y border-rule py-4">
        <Stat label="Items done" value={`${done}/${total}`} />
        <Stat label="Outcomes" value={`${withOutcome}/${total}`} />
        <Stat
          label="Sections"
          value={String(new Set(homework.tasks.map((t) => t.category)).size)}
        />
      </div>

      {!isActive ? (
        <Instruction className="mt-4">
          — this homework is archived. Open the current homework or History to iterate.
        </Instruction>
      ) : null}

      <div className="mt-auto sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-rule bg-paper/95 py-4 backdrop-blur">
        <label className="flex items-center gap-2 font-serif italic text-[12.5px] text-ink-2">
          <input
            type="checkbox"
            checked={readyToEvaluate}
            onChange={(e) => setReadyToEvaluate(e.target.checked)}
            className="h-3.5 w-3.5 rounded-sm border border-ink-2 bg-paper text-ink focus:ring-0 accent-ink"
          />
          Reviewed with {patient?.name ?? "patient"}
        </label>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPhase("iterate")}
            disabled={!isActive}
            className="btn-outline"
          >
            Iterate
          </button>
          <button
            onClick={() => setPhase("iterate")}
            disabled={!isActive || !readyToEvaluate}
            className="btn-accent"
          >
            Plan next
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-serif text-[20px] font-medium text-ink leading-none">{value}</div>
      <div className="mt-1 smallcaps">{label}</div>
    </div>
  );
}
