import clsx from "clsx";
import {
  flowDockButtonConcise,
  flowDockPillLast,
  flowDockPillNext,
  flowDockPillShell,
} from "@/components/homework/flowDockStyles";
import { Icon } from "@/components/ui/Icon";
import { useIsConciseUi } from "@/lib/uiDensity";

const labels = {
  last: "Last Homework",
  previous: "Previous Homework",
  next: "Next Homework",
} as const;

interface IterateSheetPillProps {
  variant: keyof typeof labels;
  className?: string;
  /** When provided, the pill becomes a clickable toggle for a collapsible
   *  sheet. Pass the current expanded state and a setter. */
  expanded?: boolean;
  onToggle?: () => void;
}

export function IterateSheetPill({
  variant,
  className,
  expanded,
  onToggle,
}: IterateSheetPillProps) {
  const isConcise = useIsConciseUi();
  const interactive = typeof onToggle === "function";

  const body = (
    <>
      <span
        className={clsx(
          "font-mono font-semibold uppercase tracking-widest",
          variant === "next" ? "text-paper" : "text-ink",
          isConcise ? "text-[12px]" : "text-[13.5px]",
        )}
      >
        {labels[variant]}
      </span>
      {interactive ? (
        <Icon
          name="chevron-down"
          size={isConcise ? 12 : 14}
          aria-hidden
          className={clsx(
            "ml-2 transition-transform duration-150",
            variant === "next" ? "text-paper" : "text-ink-2",
            expanded ? "rotate-180" : "rotate-0",
          )}
        />
      ) : null}
    </>
  );

  const classes = clsx(
    flowDockPillShell,
    isConcise && flowDockButtonConcise,
    variant === "next" ? flowDockPillNext : flowDockPillLast,
    interactive
      ? "pointer-events-auto cursor-pointer transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
      : "pointer-events-none",
    className,
  );

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        title={expanded ? "Collapse" : "Expand"}
        className={classes}
      >
        {body}
      </button>
    );
  }

  return <span className={classes}>{body}</span>;
}
