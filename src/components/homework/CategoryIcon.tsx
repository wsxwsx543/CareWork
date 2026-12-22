import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { categoryMeta } from "@/lib/categories";
import type { TaskCategory } from "@/types";

interface CategoryGlyphProps {
  category: TaskCategory;
  size?: number;
  emphasized?: boolean;
  className?: string;
}

/** Category icon inside an ink-stroked circle. No color fills. */
export function CategoryGlyph({
  category,
  size = 22,
  emphasized,
  className,
}: CategoryGlyphProps) {
  const meta = categoryMeta(category);
  return (
    <span
      title={meta.label}
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-full",
        emphasized ? "border border-ink text-ink" : "border border-rule-strong text-ink-2",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Icon
        name={meta.icon}
        size={Math.max(8, Math.round(size * 0.55))}
        aria-hidden
      />
    </span>
  );
}

export const CategoryIcon = CategoryGlyph;
