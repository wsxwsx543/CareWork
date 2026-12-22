import clsx from "clsx";
import type { ElementType, HTMLAttributes, ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

interface InstructionProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  className?: string;
  as?: ElementType;
}

/** Short clinician-facing hint with a leading help icon. */
export function Instruction({
  children,
  className,
  as: Tag = "p",
  ...rest
}: InstructionProps) {
  return (
    <Tag
      className={clsx("marginalia flex items-start gap-1.5", className)}
      {...rest}
    >
      <Icon
        name="help"
        size={11}
        className="mt-[2px] shrink-0 text-ink-3"
        aria-hidden
      />
      <span className="min-w-0 flex-1">{children}</span>
    </Tag>
  );
}
