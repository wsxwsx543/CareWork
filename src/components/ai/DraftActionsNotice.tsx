import clsx from "clsx";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/Icon";
import type { AiAction } from "@/lib/aiActions";
import { shouldAutoApplyChatToDraft } from "@/lib/draftSession";
import { buildActionContext, logUserAction } from "@/lib/userActionLog";
import { useDashboardStore } from "@/state/useDashboardStore";

interface DraftActionsNoticeProps {
  messageId: string;
  actions: AiAction[];
  target: "create" | "iterate";
}

export function DraftActionsNotice({
  messageId,
  actions,
  target,
}: DraftActionsNoticeProps) {
  const record = useDashboardStore((s) => s.draftApplyByMessageId[messageId]);
  const draftPresent = useDashboardStore((s) => Boolean(s.draftComposerSnapshot));
  const composerDraftActive = useDashboardStore((s) => s.composerDraftActive);
  const phase = useDashboardStore((s) => s.phase);
  const iterateEditTarget = useDashboardStore((s) => s.iterateEditTarget);
  const inDraftSession = shouldAutoApplyChatToDraft({
    composerDraftActive,
    phase,
    iterateEditTarget,
    actions,
  });
  const requestCreate = useDashboardStore((s) => s.requestCreateDraftActions);
  const requestIterate = useDashboardStore((s) => s.requestIterateDraftActions);
  const restoreCreate = useDashboardStore((s) => s.restoreCreateDraftComposer);
  const restoreIterate = useDashboardStore((s) => s.restoreIterateDraftComposer);

  const requestedRef = useRef(false);

  useEffect(() => {
    if (record || requestedRef.current || !inDraftSession) return;
    requestedRef.current = true;
    if (target === "create") {
      requestCreate(actions, messageId);
    } else {
      requestIterate(actions, messageId);
    }
  }, [
    record,
    target,
    actions,
    messageId,
    requestCreate,
    requestIterate,
    inDraftSession,
  ]);

  const pending = !record;
  const undone = record?.undone ?? false;
  const applied = record?.applied ?? 0;
  const skipped = record?.skipped ?? 0;

  const handleUndo = () => {
    if (!record || !draftPresent) return;
    if (target === "create") {
      restoreCreate(record.snapshot, messageId);
    } else {
      restoreIterate(record.snapshot, messageId);
    }
  };

  const handleReapply = () => {
    if (!draftPresent) return;
    const state = useDashboardStore.getState();
    logUserAction(
      "ai.draft.reapply",
      { target, messageId, ops: actions.map((a) => a.op) },
      buildActionContext(state),
    );
    if (target === "create") {
      requestCreate(actions, messageId);
    } else {
      requestIterate(actions, messageId);
    }
  };

  const changeLabel =
    applied === 1 ? "1 change" : `${applied} changes`;

  return (
    <div className="my-2 flex flex-wrap items-center gap-2 rounded-lg border border-rule bg-paper-2 px-2.5 py-2">
      {pending ? (
        <span className="font-serif text-[12px] text-ink-2">Updating draft…</span>
      ) : undone ? (
        <>
          <span className="font-serif text-[12px] text-ink-2">Reverted draft edits.</span>
          <button
            type="button"
            data-track-action="ai.draft.reapply"
            onClick={handleReapply}
            disabled={!draftPresent}
            className={clsx("btn-ghost text-[11px]", !draftPresent && "opacity-50")}
            title={
              !draftPresent ? "Draft no longer in composer" : "Re-apply these changes"
            }
          >
            Re-apply
          </button>
        </>
      ) : (
        <>
          <span className="font-serif text-[12px] text-ink">
            Applied {changeLabel} to draft
          </span>
          <button
            type="button"
            data-track-action="ai.draft.undo"
            onClick={handleUndo}
            disabled={!draftPresent}
            className={clsx(
              "btn-ghost inline-flex items-center gap-1 text-[11px]",
              !draftPresent && "opacity-50",
            )}
            title={
              !draftPresent ? "Draft no longer in composer" : "Undo these draft edits"
            }
          >
            <Icon name="refresh" size={11} />
            Undo
          </button>
        </>
      )}
      {!pending && skipped > 0 ? (
        <span className="w-full font-serif text-[11px] text-ink-3">
          Skipped {skipped} action{skipped === 1 ? "" : "s"} that need an assigned
          homework.
        </span>
      ) : null}
    </div>
  );
}
