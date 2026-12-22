import { useEffect, useState } from "react";

export type CardGridColumnCount = 1 | 2 | 3;

function resolveCardGridColumnCount(): CardGridColumnCount {
  if (typeof window === "undefined") return 3;
  if (window.matchMedia("(min-width: 1280px)").matches) return 3;
  if (window.matchMedia("(min-width: 640px)").matches) return 2;
  return 1;
}

export function useCardGridColumnCount(): CardGridColumnCount {
  const [columnCount, setColumnCount] = useState<CardGridColumnCount>(() =>
    resolveCardGridColumnCount(),
  );

  useEffect(() => {
    const mqSm = window.matchMedia("(min-width: 640px)");
    const mqXl = window.matchMedia("(min-width: 1280px)");
    const update = () => setColumnCount(resolveCardGridColumnCount());
    update();
    mqSm.addEventListener("change", update);
    mqXl.addEventListener("change", update);
    return () => {
      mqSm.removeEventListener("change", update);
      mqXl.removeEventListener("change", update);
    };
  }, []);

  return columnCount;
}

export function chunkRows<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

export const draftCardRowGridClass =
  "grid grid-cols-1 auto-rows-[160px] items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-3";
