import { Icon } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { buildActionContext, logUserAction } from "@/lib/userActionLog";
import { useDashboardStore } from "@/state/useDashboardStore";

export function SyntheticReviewProgress({ homeworkId }: { homeworkId: string }) {
  const syntheticSlot = useDashboardStore(
    (s) => s.syntheticReviewByHomework[homeworkId],
  );
  const phase = useDashboardStore((s) => s.phase);
  const setPhase = useDashboardStore((s) => s.setPhase);
  const initEvaluateReviewTask = useDashboardStore(
    (s) => s.initEvaluateReviewTask,
  );
  const patientName = useDashboardStore((s) => {
    const hw = s.homeworkById[homeworkId];
    if (!hw) return "Patient";
    return s.patients.find((p) => p.id === hw.patientId)?.name ?? "Patient";
  });

  const hasPending =
    (syntheticSlot?.pendingTaskPatches?.length ?? 0) > 0 &&
    !syntheticSlot?.revealed;
  const showReady =
    hasPending && !syntheticSlot?.loading && phase !== "evaluate";
  const showLoading = syntheticSlot?.loading;
  const showError = syntheticSlot?.error;

  if (!showLoading && !showReady && !showError) return null;

  const enterReview = () => {
    logUserAction(
      "nav.synthetic_enter_review",
      { homeworkId },
      buildActionContext(useDashboardStore.getState()),
    );
    setPhase("evaluate");
    initEvaluateReviewTask(homeworkId);
  };

  return (
    <>
      {showLoading ? (
        <div className="rounded-md border border-rule bg-paper-2/50 px-2.5 py-2">
          <div className="flex items-center gap-2">
            <Icon name="refresh" size={12} className="animate-spin text-ink-3" />
            <span className="font-serif text-[12.5px] text-ink-2">
              {patientName} is working on the homework outside of the clinic
            </span>
          </div>
        </div>
      ) : null}
      {showReady ? (
        <button
          type="button"
          data-track-action="nav.synthetic_enter_review"
          onClick={enterReview}
          className="w-full rounded-md border border-accent/30 bg-accent/10 px-2.5 py-2 text-left transition hover:bg-accent/15"
          title="Open Review to see patient activity"
        >
          <span className="font-serif text-[12.5px] text-ink-2">
            {patientName} completed the homework, click review to see how it goes
          </span>
        </button>
      ) : null}
      {showError ? (
        <Instruction className="text-[#7a3220]">
          Synthetic generation failed: {syntheticSlot.error}
        </Instruction>
      ) : null}
    </>
  );
}
