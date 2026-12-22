import clsx from "clsx";

interface AvatarProps {
  initials: string;
  size?: "sm" | "md" | "lg";
  emphasized?: boolean;
  className?: string;
}

/** Plain ink-outlined monogram. No color fills, no gradients. */
export function Avatar({ initials, size = "md", emphasized, className }: AvatarProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center justify-center rounded-full font-mono uppercase",
        emphasized
          ? "border border-ink text-ink"
          : "border border-rule-strong text-ink-2",
        size === "sm" && "h-6 w-6 text-[10px]",
        size === "md" && "h-8 w-8 text-[11px]",
        size === "lg" && "h-10 w-10 text-[12px]",
        className,
      )}
    >
      {initials}
    </span>
  );
}
