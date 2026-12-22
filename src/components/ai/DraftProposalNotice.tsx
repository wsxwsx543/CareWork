import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import type { ComposerValue } from "@/components/homework/HomeworkComposer";
import { Icon } from "@/components/ui/Icon";
import { shouldAutoApplyChatToDraft } from "@/lib/draftSession";
import { buildActionContext, logUserAction } from "@/lib/userActionLog";
import { useDashboardStore } from "@/state/useDashboardStore";
import type { Proposal } from "@/types";

interface DraftProposalNoticeProps {
  messageId: string;
  proposal: Proposal;
}

export function DraftProposalNotice({
  messageId,
  proposal,
}: DraftProposalNoticeProps) {
  const applyProposalToDraft = useDashboardStore((s) => s.applyProposalToDraft);
  const restoreCreate = useDashboardStore((s) => s.restoreCreateDraftComposer);
  const restoreIterate = useDashboardStore((s) => s.restoreIterateDraftComposer);
  const draftComposerSnapshot = useDashboardStore((s) => s.draftComposerSnapshot);
  const composerDraftActive = useDashboardStore((s) => s.composerDraftActive);
  const phase = useDashboardStore((s) => s.phase);
  const iterateEditTarget = useDashboardStore((s) => s.iterateEditTarget);

  const appliedRef = useRef(false);
  const [snapshot, setSnapshot] = useState<ComposerValue | null>(null);
  const [undone, setUndone] = useState(false);

  useEffect(() => {
    if (appliedRef.current) return;
    if (
      !shouldAutoApplyChatToDraft({
        composerDraftActive,
        phase,
        iterateEditTarget,
      })
    ) {
      return;
    }
    appliedRef.current = true;
    const prev = useDashboardStore.getState().draftComposerSnapshot;
    if (prev) setSnapshot(JSON.parse(JSON.stringify(prev)) as ComposerValue);
    applyProposalToDraft(proposal);
  }, [proposal, applyProposalToDraft, composerDraftActive, phase, iterateEditTarget]);

  const draftPresent = Boolean(draftComposerSnapshot);

  const handleUndo = () => {
    if (!snapshot) return;
    const target = phase === "create" ? "create" : "iterate";
    if (target === "create") restoreCreate(snapshot, messageId);
    else restoreIterate(snapshot, messageId);
    setUndone(true);
  };

  const handleReapply = () => {
    appliedRef.current = false;
    const prev = useDashboardStore.getState().draftComposerSnapshot;
    if (prev) setSnapshot(JSON.parse(JSON.stringify(prev)) as ComposerValue);
    applyProposalToDraft(proposal);
    setUndone(false);
    logUserAction(
      "ai.proposal.reapply",
      {
        messageId,
        kind: proposal.kind,
        taskCount: proposal.tasks.length,
      },
      buildActionContext(useDashboardStore.getState()),
    );
  };

  const count = proposal.tasks.length;

  return (
    <div className="my-2 flex flex-wrap items-center gap-2 rounded-lg border border-rule bg-paper-2 px-2.5 py-2">
      {undone ? (
        <>
          <span className="font-serif text-[12px] text-ink-2">
            Reverted draft to previous version.
          </span>
          <button
            type="button"
            data-track-action="ai.proposal.reapply"
            onClick={handleReapply}
            className="btn-ghost text-[11px]"
          >
            Re-apply
          </button>
        </>
      ) : (
        <>
          <span className="font-serif text-[12px] text-ink">
            Updated draft with {count} task{count === 1 ? "" : "s"}.
          </span>
          <button
            type="button"
            data-track-action="ai.proposal.undo"
            onClick={handleUndo}
            disabled={!snapshot || !draftPresent}
            className={clsx(
              "btn-ghost inline-flex items-center gap-1 text-[11px]",
              (!snapshot || !draftPresent) && "opacity-50",
            )}
            title={
              !snapshot
                ? "No previous draft to restore"
                : !draftPresent
                  ? "Draft no longer in composer"
                  : "Undo this draft update"
            }
          >
            <Icon name="refresh" size={11} />
            Undo
          </button>
        </>
      )}
    </div>
  );
}
