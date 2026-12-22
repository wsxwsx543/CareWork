import type { Homework, Patient } from "@/types";

/** ISO yyyy-mm-dd for "today". Comparable lexicographically to ISO date
 *  fields like `dueAt` / `nextVisit`, which is good enough for visit-day
 *  scheduling logic. */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** True iff this homework has been reviewed/closed (clinician finished
 *  evaluating it). Once reviewed, an archived packet should not surface
 *  another "needs evaluation" cue. */
export function isEvaluated(hw: Homework | undefined | null): boolean {
  if (!hw) return false;
  return Boolean(hw.reviewedAt);
}

/**
 * True iff this homework is the patient's active packet AND has reached
 * the check-in date — either its own due date or the patient's next-visit
 * date — without yet being reviewed. This is the signal we use to:
 *   - put a dot on the patient in the sidebar
 *   - put a dot on the "Current homework" tab
 *   - highlight the focused packet's cover when in view
 *   - flag the FlowBar's Evaluate button as the recommended next step
 */
export function needsEvaluation(
  hw: Homework | undefined | null,
  patient: Patient | undefined | null,
  today: string = todayIso(),
): boolean {
  if (!hw || hw.status !== "active") return false;
  if (hw.reviewedAt) return false;
  const dueReached = hw.dueAt ? today >= hw.dueAt : false;
  const visitReached = patient?.nextVisit ? today >= patient.nextVisit : false;
  return dueReached || visitReached;
}
