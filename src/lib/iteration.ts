import type { IterationType } from "@/types";

export interface IterationMeta {
  label: string;
  verb: string;
  short: string;
}

const meta: Record<IterationType, IterationMeta> = {
  initial: { label: "Initial",  verb: "started",            short: "init" },
  refine:  { label: "Refined",  verb: "refined",            short: "refined" },
  pivot:   { label: "Pivoted",  verb: "pivoted",            short: "pivoted" },
  revert:  { label: "Reverted", verb: "reverted to earlier", short: "reverted" },
};

export function iterationMeta(t: IterationType): IterationMeta {
  return meta[t];
}
