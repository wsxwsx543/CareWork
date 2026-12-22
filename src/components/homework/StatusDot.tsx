import type { TaskStatus } from "@/types";

const dotClass = "inline-block size-2 shrink-0 rounded-full";

export function StatusDot({ status }: { status: TaskStatus }) {
  if (status === "done") {
    return <span className={`${dotClass} bg-ink`} title="Done" />;
  }
  if (status === "skipped") {
    return (
      <span
        className={`${dotClass} border border-ink-3`}
        style={{
          background:
            "repeating-linear-gradient(-45deg, transparent, transparent 1px, #86807a 1px, #86807a 2px)",
        }}
        title="Skipped"
      />
    );
  }
  if (status === "in_progress") {
    return (
      <span
        className={`${dotClass} border border-ink bg-paper`}
        title="Ongoing"
      />
    );
  }
  return (
    <span
      className={`${dotClass} border border-rule-strong bg-paper`}
      title="Not started"
    />
  );
}
