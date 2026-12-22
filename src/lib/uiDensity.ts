import clsx from "clsx";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { UiDensity } from "@/types";

const STORAGE_KEY = "carework-ui-density";

export function loadUiDensity(): UiDensity {
  return "card";
}

export function saveUiDensity(density: UiDensity) {
  try {
    localStorage.setItem(STORAGE_KEY, density);
  } catch {
    /* ignore */
  }
}

export function useUiDensity(): UiDensity {
  return useDashboardStore((s) => s.uiDensity);
}

export function useIsConciseUi(): boolean {
  return useDashboardStore((s) => s.uiDensity === "concise");
}

export function useIsCardUi(): boolean {
  return useDashboardStore((s) => s.uiDensity === "card");
}

/** Pick concise or standard Tailwind class strings. */
export function density(
  isConcise: boolean,
  conciseClass: string,
  standardClass = "",
): string {
  return isConcise ? conciseClass : standardClass;
}

export function useDensityClass(
  conciseClass: string,
  standardClass = "",
): string {
  const isConcise = useIsConciseUi();
  return clsx(density(isConcise, conciseClass, standardClass));
}
