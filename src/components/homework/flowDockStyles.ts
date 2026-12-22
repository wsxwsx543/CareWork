/** Shared chrome for the bottom phase-flow dock (Create/Review + aux actions). */
export const flowDockShell =
  "inline-flex min-h-[48px] items-stretch overflow-hidden rounded-full border-2 border-rule-strong bg-paper shadow-[0_14px_36px_-12px_rgba(23,21,19,0.45),0_2px_0_rgba(23,21,19,0.06)]";

export const flowDockButtonBase =
  "group relative flex h-full min-h-[48px] items-center transition gap-2.5 px-5 py-3";

export const flowDockButtonConcise =
  "h-full min-h-[48px] gap-2 px-4 py-2";

/** Active accent chrome — matches FlowBar selected step. */
export const flowDockActive =
  "bg-accent text-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]";

export const flowDockDisabled =
  "cursor-not-allowed bg-paper-2/60 text-ink-3 opacity-60";

/** Icon-only circular aux action shell (no fill — pair with flowDockActive). */
export const flowDockCircleButton =
  "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-rule-strong shadow-[0_14px_36px_-12px_rgba(23,21,19,0.45),0_2px_0_rgba(23,21,19,0.06)] transition";

/** Iterate sheet labels — same shape as dock pills, softer shadow, no default fill. */
export const flowDockPillShell =
  "inline-flex min-h-[48px] items-center justify-center overflow-hidden rounded-full border-2 border-rule-strong px-5 py-3 shadow-[0_6px_16px_-8px_rgba(23,21,19,0.22),0_1px_0_rgba(23,21,19,0.04)]";

export const flowDockPillLast = "bg-paper text-ink";

export const flowDockPillNext =
  "border-accent bg-accent text-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_6px_16px_-8px_rgba(23,21,19,0.22)]";
