import { useState } from "react";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { Avatar } from "@/components/ui/Avatar";
import { AddPatientModal } from "@/components/patients/AddPatientModal";
import { useIsConciseUi } from "@/lib/uiDensity";
import { useDashboardStore } from "@/state/useDashboardStore";
import { needsEvaluation } from "@/lib/evaluation";
import type { Homework } from "@/types";

const general = [
  { id: "patients", label: "Patients", active: true },
  { id: "homework", label: "Homework" },
  { id: "calendar", label: "Visits" },
  { id: "messages", label: "Messages", count: 4 },
];

export function Sidebar() {
  const patients = useDashboardStore((s) => s.patients);
  const selectedPatientId = useDashboardStore((s) => s.selectedPatientId);
  const selectPatient = useDashboardStore((s) => s.selectPatient);
  const homeworkById = useDashboardStore((s) => s.homeworkById);
  const [addOpen, setAddOpen] = useState(false);
  const isConcise = useIsConciseUi();

  // Map: patientId -> active homework (if any), so we can flag patients
  // whose active packet is now at/past its check-in date.
  const activeByPatient = new Map<string, Homework>();
  for (const hw of Object.values(homeworkById)) {
    if (hw.status === "active") activeByPatient.set(hw.patientId, hw);
  }

  return (
    <aside data-tour="patients" className={clsx("hidden md:flex shrink-0 flex-col border-r border-rule bg-paper", isConcise ? "md:w-[200px] gap-5 px-4 py-5" : "md:w-[232px] gap-7 px-5 py-6")}>
      <div className="px-1">
        <div className="font-serif text-[20px] font-semibold leading-none text-ink">
          CareWork
        </div>
        <div className="mt-1 smallcaps">Between-session care</div>
      </div>

      <nav className="space-y-0.5">
        {general.map((item) => (
          <button
            key={item.id}
            className={clsx(
              "group relative flex w-full items-center justify-between py-1.5 pl-3 pr-2 text-[13.5px] transition",
              item.active
                ? "text-ink font-semibold"
                : "text-ink-2 hover:text-ink",
            )}
          >
            {item.active && (
              <span className="absolute left-0 top-1.5 bottom-1.5 w-[2px] bg-ink" />
            )}
            <span>{item.label}</span>
            {item.count ? (
              <span className="font-serif italic text-[12px] text-ink-3">
                ({item.count})
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="flex-1 overflow-hidden">
        <div className="pl-3 pr-0.5 py-1">
          <span className="text-[12.5px] font-semibold uppercase tracking-widest text-ink">
            My panel
          </span>
        </div>
        {!isConcise ? (
          <Instruction className="mt-1 px-3">
            Tap Add Patient to add a patient; click any name to open their ledger.
          </Instruction>
        ) : null}
        <div className="mt-2 space-y-px overflow-y-auto pb-6">
          {patients.map((p) => {
            const activeHw = activeByPatient.get(p.id);
            const flagged = needsEvaluation(activeHw, p);
            return (
              <button
                key={p.id}
                onClick={() => selectPatient(p.id)}
                className={clsx(
                  "group relative flex w-full items-center gap-2.5 py-2 pl-3 pr-2 text-left transition",
                  selectedPatientId === p.id
                    ? "text-ink"
                    : "text-ink-2 hover:text-ink",
                )}
                title={
                  flagged
                    ? `${p.name} — homework ready for evaluation`
                    : undefined
                }
              >
                {selectedPatientId === p.id && (
                  <span className="absolute left-0 top-2 bottom-2 w-[2px] bg-ink" />
                )}
                <Avatar
                  initials={p.initials}
                  size="sm"
                  emphasized={selectedPatientId === p.id}
                />
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={clsx(
                        "truncate text-[13px]",
                        selectedPatientId === p.id ? "font-semibold" : "",
                      )}
                    >
                      {p.name}
                    </span>
                    {flagged ? <NeedsEvalDot /> : null}
                  </div>
                  <div className="truncate text-[11px] text-ink-3">
                    {p.primaryCondition}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="mt-3 flex w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-4 py-2 text-[12.5px] font-semibold text-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition hover:opacity-90"
          title="Add patient"
        >
          <Icon name="plus" size={14} />
          Add Patient
        </button>
      </div>

      <div className="space-y-0.5 border-t border-rule pt-4 pl-3 pr-2">
        <button className="flex w-full items-center justify-between py-1 text-[12.5px] text-ink-2 hover:text-ink">
          Settings
          <Icon name="settings" size={13} />
        </button>
        <button className="flex w-full items-center justify-between py-1 text-[12.5px] text-ink-2 hover:text-ink">
          Help
          <Icon name="help" size={13} />
        </button>
        <button className="flex w-full items-center justify-between py-1 text-[12.5px] text-ink-3 hover:text-ink">
          Log out
          <Icon name="logout" size={13} />
        </button>
      </div>

      <AddPatientModal open={addOpen} onClose={() => setAddOpen(false)} />
    </aside>
  );
}

/** Small accent dot meaning "this row has homework due for evaluation". */
function NeedsEvalDot() {
  return (
    <span
      aria-label="Needs evaluation"
      className="inline-flex h-2 w-2 shrink-0 rounded-full bg-accent"
    />
  );
}
