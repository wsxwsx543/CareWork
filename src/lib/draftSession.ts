import type { AiAction } from "@/lib/aiActions";
import { normalizeTaskRef } from "@/lib/aiActions";
import type { Phase } from "@/types";

export type IterateEditTarget = "reference" | "workspace";

/** True while the clinician has an uncommitted composer draft (before Assign). */
export function isComposerDraftSession(
  composerDraftActive: boolean,
  phase: Phase | null,
): boolean {
  return composerDraftActive && (phase === "create" || phase === "iterate");
}

/** During iterate, reference = last homework slide; everything else = next-draft composer. */
export function shouldAutoApplyChatToDraft(opts: {
  composerDraftActive: boolean;
  phase: Phase | null;
  iterateEditTarget: IterateEditTarget | null;
  actions?: AiAction[];
}): boolean {
  if (opts.phase === "iterate") {
    return opts.iterateEditTarget !== "reference";
  }
  if (opts.phase === "create") {
    return true;
  }
  if (!isComposerDraftSession(opts.composerDraftActive, opts.phase)) return false;
  if (opts.actions?.some((a) => actionTargetsActiveHomework(a))) {
    return false;
  }
  return true;
}

export function shouldIncludeDraftInPrompt(opts: {
  composerDraftActive: boolean;
  phase: Phase | null;
  iterateEditTarget: IterateEditTarget | null;
}): boolean {
  if (opts.phase === "iterate") {
    return opts.iterateEditTarget !== "reference";
  }
  if (opts.phase === "create") {
    return true;
  }
  return shouldAutoApplyChatToDraft(opts);
}

function actionTargetsActiveHomework(action: AiAction): boolean {
  if (!("ref" in action) || !action.ref) return false;
  const token = normalizeTaskRef(action.ref);
  return /^T\d+$/.test(token);
}
