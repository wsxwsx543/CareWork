import { useState, type ReactNode } from "react";
import clsx from "clsx";
import { Disclosure } from "@/components/ui/Disclosure";
import { useIsCardUi, useIsConciseUi } from "@/lib/uiDensity";

interface DensitySectionProps {
  title: ReactNode;
  /** When concise, disclosure starts open if true. */
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** In standard mode, optional wrapper so layouts can keep borders / padding. */
  standardClassName?: string;
  /** Chevron points up when collapsed (for bottom-anchored disclosures). */
  chevronReversed?: boolean;
}

/**
 * In standard mode renders children inline. In concise or card mode wraps them
 * in a collapsible disclosure so secondary content stays one tap away.
 */
export function DensitySection({
  title,
  defaultOpen = false,
  children,
  className,
  bodyClassName = "px-3 pb-3 pt-1",
  standardClassName,
  chevronReversed,
}: DensitySectionProps) {
  const isConcise = useIsConciseUi();
  const isCard = useIsCardUi();
  const isCollapsible = isConcise || isCard;
  const [open, setOpen] = useState(defaultOpen);

  if (!isCollapsible) {
    if (standardClassName) {
      return <div className={standardClassName}>{children}</div>;
    }
    return <>{children}</>;
  }

  return (
    <Disclosure
      open={open}
      onOpenChange={setOpen}
      className={clsx(!className && "rounded-md", className)}
      header={<span className="smallcaps-ink">{title}</span>}
      bodyClassName={bodyClassName}
      chevronReversed={chevronReversed}
    >
      {children}
    </Disclosure>
  );
}
