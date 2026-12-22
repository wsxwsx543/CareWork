import type { HomeworkStatus } from "@/types";

const labels: Record<HomeworkStatus, string> = {
  draft: "not started",
  active: "ongoing",
  in_review: "under review",
  completed: "done",
};

/** Italic serif phrase, no color. */
export function StatusLabel({ status }: { status: HomeworkStatus }) {
  return (
    <span className="font-sans italic text-[12.5px] text-ink-2">
      {labels[status]}
    </span>
  );
}

// Backwards-compatible alias for any imports.
export const StatusPill = StatusLabel;
