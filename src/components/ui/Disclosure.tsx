import clsx from "clsx";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

interface DisclosureProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  header: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  dataRef?: string;
  /** When true, chevron points up while collapsed (for bottom-anchored panels). */
  chevronReversed?: boolean;
}

export function Disclosure({
  open,
  onOpenChange,
  header,
  children,
  className,
  headerClassName,
  bodyClassName,
  dataRef,
  chevronReversed = false,
}: DisclosureProps) {
  return (
    <div className={clsx("border border-rule bg-paper-2", className)} data-ref={dataRef}>
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        className={clsx(
          "flex w-full items-center gap-2 px-3 py-2.5 text-left transition hover:bg-paper-3/50",
          headerClassName,
        )}
        aria-expanded={open}
      >
        {header}
        <Icon
          name="chevron-down"
          size={14}
          className={clsx(
            "ml-auto shrink-0 origin-center text-ink-3 transition-transform duration-200 ease-in-out",
            chevronReversed
              ? open
                ? "rotate-0"
                : "rotate-180"
              : open
                ? "rotate-180"
                : "rotate-0",
          )}
        />
      </button>
      <div
        className={clsx(
          "grid transition-[grid-template-rows] duration-200 ease-in-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
        aria-hidden={!open}
      >
        <div className="min-h-0 overflow-hidden">
          <div className={bodyClassName}>{children}</div>
        </div>
      </div>
    </div>
  );
}
