import clsx from "clsx";
import { useEffect } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { MainTabs } from "@/components/homework/MainTabs";
import { CurrentHomeworkView } from "@/components/homework/CurrentHomeworkView";
import { CardHomeworkView } from "@/components/homework/CardHomeworkView";
import { HistoryTimeline } from "@/components/homework/HistoryTimeline";
import { ComposerRail } from "@/components/homework/ComposerRail";
import { FlowBar } from "@/components/homework/FlowBar";
import {
  PhaseFlowDockLeft,
  PhaseFlowDockRight,
} from "@/components/homework/PhaseFlowDock";
import { AiDrawer } from "@/components/ai/AiDrawer";
import { AiButton } from "@/components/ai/AiButton";
import { Instruction } from "@/components/ui/Instruction";
import { ModalHost } from "@/components/homework/modals/ModalHost";
import { TutorialOverlay } from "@/components/tutorial/TutorialOverlay";
import { hasSeenTutorial, markTutorialSeen } from "@/lib/tutorialAccess";
import { useDragSource } from "@/lib/dragToAi";
import { useIsCardUi, useIsConciseUi } from "@/lib/uiDensity";
import {
  useDashboardStore,
  useFocusedHomework,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import type { Patient } from "@/types";

function fmtDate(iso?: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default function AppShell() {
  const aiOpen = useDashboardStore((s) => s.aiDrawerOpen);
  const historyOpen = useDashboardStore((s) => s.historyOpen);
  const tutorialOpen = useDashboardStore((s) => s.tutorialOpen);
  const setTutorialOpen = useDashboardStore((s) => s.setTutorialOpen);
  const uiDensity = useDashboardStore((s) => s.uiDensity);
  const isConcise = useIsConciseUi();
  const isCard = useIsCardUi();
  const patient = useSelectedPatient();

  // First visit: open the guided tour automatically. The flag is only
  // written when the tour is closed, so a mid-tour reload shows it again.
  useEffect(() => {
    if (!hasSeenTutorial()) setTutorialOpen(true);
  }, [setTutorialOpen]);

  const closeTutorial = () => {
    markTutorialSeen();
    setTutorialOpen(false);
  };

  return (
    <div
      data-ui-density={uiDensity}
      className="flex h-screen w-screen overflow-hidden bg-paper text-ink"
    >
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex min-h-0 flex-1">
          <div className="relative flex min-w-0 flex-1 flex-col">
            <div
              className={clsx(
                "flex shrink-0 flex-col pt-7",
                isConcise || isCard ? "gap-3 px-5" : "gap-4 px-8",
              )}
            >
              <section
                className={clsx(
                  "flex flex-wrap items-end justify-between",
                  isConcise || isCard ? "gap-2" : "gap-4",
                )}
              >
                <PatientHeading patient={patient} />
                <div
                  className={clsx(
                    "flex flex-col items-end text-right",
                    isConcise || isCard ? "gap-0.5" : "gap-2",
                  )}
                >
                  {!isCard ? <CurrentPacketLine /> : null}
                  {isConcise || isCard ? (
                    <span
                      className="font-mono text-[10px] uppercase tracking-wider text-ink-3"
                      title={`Next visit · ${fmtDate(patient?.nextVisit)}`}
                    >
                      Visit {fmtDate(patient?.nextVisit)}
                    </span>
                  ) : (
                    <div className="font-mono text-[11px] uppercase tracking-wider text-ink-3">
                      Next visit · {fmtDate(patient?.nextVisit)}
                    </div>
                  )}
                </div>
              </section>

              <section data-tour="timeline" className="flex flex-col gap-1">
                <MainTabs />
              </section>

              {historyOpen ? (
                <section className="max-h-[36vh] overflow-y-auto rounded-md border border-rule-strong bg-paper-2/40 p-4">
                  <HistoryTimeline embedded />
                </section>
              ) : null}
            </div>

            <section
              className={clsx(
                "flex min-h-0 flex-1 pt-4",
                isConcise || isCard ? "gap-4 px-5" : "gap-6 px-8",
              )}
            >
              <div
                data-tour="homework"
                className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip"
              >
                {isCard ? <CardHomeworkView /> : <CurrentHomeworkView />}
                <div
                  className={clsx(
                    "pointer-events-none absolute inset-x-5 z-40 grid grid-cols-[1fr_auto_1fr] items-center gap-3",
                    isConcise ? "bottom-4" : "bottom-6",
                  )}
                >
                  <div className="pointer-events-auto flex justify-start">
                    <PhaseFlowDockLeft />
                  </div>
                  <div className="pointer-events-auto justify-self-center">
                    <FlowBar />
                  </div>
                  <div className="pointer-events-auto flex justify-end">
                    <PhaseFlowDockRight />
                  </div>
                </div>
              </div>
              {!isCard ? <ComposerRail /> : null}
            </section>
          </div>

          {aiOpen ? <AiDrawer /> : null}
        </main>
      </div>
      <ModalHost />
      {tutorialOpen ? <TutorialOverlay onClose={closeTutorial} /> : null}
    </div>
  );
}

function PatientHeading({ patient }: { patient: Patient | undefined }) {
  const phase = useDashboardStore((s) => s.phase);
  const isConcise = useIsConciseUi();
  const isCard = useIsCardUi();
  const tight = isConcise || isCard;
  const drag = useDragSource(
    patient
      ? {
          kind: "patient",
          id: patient.id,
          label: `Patient: ${patient.name}`,
          excerpt: `${patient.primaryCondition} · ${patient.age ?? "?"} · ${patient.pronouns ?? ""}. ${patient.ehrSummary ?? ""}`,
        }
      : null,
  );
  return (
    <div
      {...drag}
      className={clsx("min-w-0", patient && "cursor-grab active:cursor-grabbing")}
    >
      <div className="smallcaps">Patient ledger</div>
      <div className="mt-1 flex items-center gap-3">
        <h1
          className={clsx(
            "font-serif font-semibold leading-none tracking-tight text-ink",
            tight ? "text-[28px]" : "text-[34px]",
          )}
        >
          {patient ? patient.name : "My Patients"}
        </h1>
        {patient && !tight ? (
          <AiButton
            mode="summary"
            label="Summarize patient"
            title="Three-bullet patient summary"
            prompt="In 3 short markdown bullets: (1) who this patient is clinically and where they are in their condition, (2) the key recent labs / meds context, (3) the one priority for the next visit. Plain text bullets, no greeting."
          />
        ) : null}
      </div>
      {!tight ? (
        <p className="mt-2 max-w-prose font-serif italic text-[14px] text-ink-2">
          {patient
            ? `${patient.primaryCondition}. One homework at a time, evolving across visits.`
            : "Select a patient from the panel to begin."}
        </p>
      ) : patient ? (
        <p
          className="mt-1 max-w-prose truncate font-serif italic text-[13px] text-ink-2"
          title={`${patient.primaryCondition}. One homework at a time, evolving across visits.`}
        >
          {patient.primaryCondition}
        </p>
      ) : null}
      {patient && phase === null && !tight ? (
        <Instruction className="mt-2">
          Use the bar at the bottom to switch modes — Create or Review.
        </Instruction>
      ) : null}
    </div>
  );
}

function CurrentPacketLine() {
  const homework = useFocusedHomework();
  const isConcise = useIsConciseUi();
  if (!homework) {
    return (
      <div className="font-mono text-[11px] uppercase tracking-wider text-ink-3">
        No active homework
      </div>
    );
  }
  const total = homework.tasks.length;
  const done = homework.tasks.filter((t) => t.status === "done").length;
  const isActive = homework.status === "active";
  return (
    <div className="flex flex-wrap items-baseline justify-end gap-x-3 gap-y-0.5">
      <span className="font-mono text-[12px] tabular-nums text-ink">
        Hw No. {String(homework.version).padStart(3, "0")}
      </span>
      {!isActive ? (
        <span className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
          archived
        </span>
      ) : null}
      <span
        className={clsx(
          "truncate font-serif text-ink",
          isConcise ? "max-w-[180px] text-[13px]" : "max-w-[260px] text-[14px]",
        )}
        title={homework.title}
      >
        {homework.title}
      </span>
      <span className="font-mono text-[11px] tabular-nums text-ink-3">
        {done}/{total} · due {fmtDate(homework.dueAt)}
      </span>
    </div>
  );
}
