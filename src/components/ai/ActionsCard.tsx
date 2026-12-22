import clsx from "clsx";
import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { categoryMeta } from "@/lib/categories";
import type { AiAction } from "@/lib/aiActions";
import { taskTitleForRef } from "@/lib/aiActions";
import {
  useCurrentHomework,
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";

interface ActionsCardProps {
  messageId: string;
  actions: AiAction[];
}

function groupActions(actions: AiAction[]) {
  const adds: AiAction[] = [];
  const edits: AiAction[] = [];
  const removals: AiAction[] = [];
  const notes: AiAction[] = [];
  const header: AiAction[] = [];

  for (const a of actions) {
    switch (a.op) {
      case "add_task":
        adds.push(a);
        break;
      case "update_task":
      case "toggle_task_status":
        edits.push(a);
        break;
      case "remove_task":
        removals.push(a);
        break;
      case "set_task_outcome":
      case "set_section_note":
        notes.push(a);
        break;
      case "update_packet_header":
        header.push(a);
        break;
    }
  }
  return { adds, edits, removals, notes, header };
}

function ActionLine({
  action,
  homeworkId,
}: {
  action: AiAction;
  homeworkId: string | undefined;
}) {
  const hw = useDashboardStore((s) =>
    homeworkId ? s.homeworkById[homeworkId] : undefined,
  );

  switch (action.op) {
    case "add_task":
      return (
        <span>
          Add <strong>{action.title}</strong> ({categoryMeta(action.category).label})
        </span>
      );
    case "remove_task":
      return (
        <span>
          Remove{" "}
          <strong>{hw ? taskTitleForRef(hw, action.ref) : action.ref}</strong>{" "}
          <span className="font-mono text-ink-3">({action.ref})</span>
        </span>
      );
    case "update_task": {
      const fields = Object.keys(action.patch).join(", ");
      return (
        <span>
          Edit <strong>{hw ? taskTitleForRef(hw, action.ref) : action.ref}</strong>
          {fields ? ` — ${fields}` : null}
        </span>
      );
    }
    case "toggle_task_status":
      return (
        <span>
          Set <strong>{hw ? taskTitleForRef(hw, action.ref) : action.ref}</strong> to{" "}
          {action.status.replace("_", " ")}
        </span>
      );
    case "set_task_outcome":
      return (
        <span>
          Note on <strong>{hw ? taskTitleForRef(hw, action.ref) : action.ref}</strong>
          : &ldquo;{action.outcome}&rdquo;
        </span>
      );
    case "set_section_note":
      return (
        <span>
          Section note ({categoryMeta(action.category).label}): &ldquo;{action.note}&rdquo;
        </span>
      );
    case "update_packet_header": {
      const fields = Object.keys(action.patch).join(", ");
      return <span>Update homework {fields || "header"}</span>;
    }
    default:
      return null;
  }
}

function ActionGroup({
  title,
  items,
  homeworkId,
}: {
  title: string;
  items: AiAction[];
  homeworkId: string | undefined;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <div className="smallcaps mb-1">{title}</div>
      <ul className="space-y-1 pl-1">
        {items.map((action, i) => (
          <li
            key={`${action.op}-${i}`}
            className="flex gap-2 font-serif text-[12.5px] leading-snug text-ink"
          >
            <span className="font-mono text-[10px] text-ink-3">·</span>
            <span className="min-w-0 flex-1">
              <ActionLine action={action} homeworkId={homeworkId} />
              {"reason" in action && action.reason ? (
                <span className="mt-0.5 block font-serif italic text-[11.5px] text-ink-3">
                  {action.reason}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ActionsCard({ messageId, actions }: ActionsCardProps) {
  const phase = useDashboardStore((s) => s.phase);
  const iterateEditTarget = useDashboardStore((s) => s.iterateEditTarget);
  const iterateReferenceHomeworkId = useDashboardStore(
    (s) => s.iterateReferenceHomeworkId,
  );
  const homeworkById = useDashboardStore((s) => s.homeworkById);
  const record = useDashboardStore((s) => s.homeworkApplyByMessageId[messageId]);
  const focused = useFocusedHomework();
  const current = useCurrentHomework();
  const applyAiActions = useDashboardStore((s) => s.applyAiActions);
  const restoreHomeworkSnapshot = useDashboardStore((s) => s.restoreHomeworkSnapshot);
  const [applyError, setApplyError] = useState<string | null>(null);

  const applied = Boolean(record && !record.undone);
  const snapshot = record?.snapshot ?? null;

  const activeHomework = useMemo(() => {
    if (phase === "iterate") {
      if (iterateEditTarget === "reference") {
        const refId = iterateReferenceHomeworkId ?? current?.id;
        if (refId) return homeworkById[refId] ?? current ?? focused;
      }
      return null;
    }
    return focused ?? current;
  }, [
    phase,
    iterateEditTarget,
    iterateReferenceHomeworkId,
    homeworkById,
    current,
    focused,
  ]);

  const groups = groupActions(actions);
  const canApply =
    Boolean(activeHomework?.id) &&
    (phase === "iterate" && iterateEditTarget === "reference"
      ? true
      : activeHomework?.status === "active");

  const handleApply = () => {
    if (!activeHomework?.id || !canApply) return;
    setApplyError(null);
    const result = applyAiActions(activeHomework.id, actions, messageId);
    if (!result) {
      setApplyError("Could not apply — homework not found.");
      return;
    }
    if (result.applied === 0) {
      setApplyError(
        result.skipped > 0
          ? "No changes applied — task refs did not match this homework."
          : "No changes were applied.",
      );
      return;
    }
  };

  const handleUndo = () => {
    if (!snapshot) return;
    restoreHomeworkSnapshot(snapshot, messageId);
    setApplyError(null);
  };

  return (
    <div className="my-3 rounded-xl border border-rule-strong bg-paper-2 p-3 shadow-[0_4px_12px_-8px_rgba(23,21,19,0.15)]">
      <div className="smallcaps-ink text-[#8a3b2b]">Suggested changes</div>
      <div className="mt-2 space-y-2.5">
        <ActionGroup title="Add" items={groups.adds} homeworkId={activeHomework?.id} />
        <ActionGroup title="Edit" items={groups.edits} homeworkId={activeHomework?.id} />
        <ActionGroup
          title="Remove"
          items={groups.removals}
          homeworkId={activeHomework?.id}
        />
        <ActionGroup title="Notes" items={groups.notes} homeworkId={activeHomework?.id} />
        <ActionGroup
          title="Homework"
          items={groups.header}
          homeworkId={activeHomework?.id}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-rule pt-2.5">
        <button
          type="button"
          data-track-action="ai.actions.apply"
          onClick={handleApply}
          disabled={applied || !canApply}
          className={clsx("btn-accent text-[11px]", applied && "opacity-60")}
          title={
            !canApply
              ? "Only the active homework can be edited from chat"
              : undefined
          }
        >
          Apply
        </button>
        <button
          type="button"
          data-track-action="ai.actions.undo"
          onClick={handleUndo}
          disabled={!applied || !snapshot}
          className="btn-ghost inline-flex items-center gap-1 text-[11px]"
        >
          <Icon name="refresh" size={11} />
          Undo
        </button>
        <span className="font-serif italic text-[11.5px] text-ink-3">
          {applied
            ? "Applied to the homework on the left."
            : applyError
              ? applyError
              : !canApply
                ? "Generate or assign a homework to apply."
                : "Preview — Apply writes to the live homework."}
        </span>
      </div>
    </div>
  );
}
