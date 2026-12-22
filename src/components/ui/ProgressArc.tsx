import clsx from "clsx";

interface ProgressArcProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  /** Show "n/total" in the center; defaults to a percentage. */
  centerLabel?: string;
  className?: string;
}

/** Hairline progress arc, no color. */
export function ProgressArc({
  value,
  size = 56,
  strokeWidth = 1.25,
  centerLabel,
  className,
}: ProgressArcProps) {
  const v = Math.max(0, Math.min(1, value));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - v);
  return (
    <div
      className={clsx(
        "relative inline-flex items-center justify-center",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-rule-strong"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth + 0.25}
          strokeLinecap="butt"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="text-ink"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center font-mono text-[11px] text-ink tabular-nums">
        {centerLabel ?? `${Math.round(v * 100)}%`}
      </div>
    </div>
  );
}

interface ProgressTicksProps {
  done: number;
  total: number;
  className?: string;
  /** Override the default aria-label (e.g. patient-log wording). */
  ariaLabel?: string;
}

/** Ten unit-marks like a printed checklist. Filled = completed. */
export function ProgressTicks({
  done,
  total,
  className,
  ariaLabel,
}: ProgressTicksProps) {
  const units = Math.max(1, total);
  const filled = Math.round((Math.max(0, Math.min(units, done)) / units) * 10);
  return (
    <div
      className={clsx(
        "inline-flex items-end gap-[3px] h-3.5 leading-none",
        className,
      )}
      aria-label={ariaLabel ?? `${done} of ${total} done`}
    >
      {Array.from({ length: 10 }).map((_, i) => (
        <span
          key={i}
          className={clsx(
            "w-[3px] rounded-sm",
            i < filled ? "bg-ink h-full" : "bg-rule-strong h-2/3",
          )}
        />
      ))}
    </div>
  );
}
