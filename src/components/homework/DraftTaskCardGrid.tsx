import { useEffect, useRef, useState } from "react";
import {
  AddDraftTaskCard,
  DraftTaskCard,
} from "@/components/homework/DraftTaskCard";
import { DraftTaskEditPanel } from "@/components/homework/DraftTaskEditPanel";
import type { DraftTask } from "@/components/homework/HomeworkComposer";
import {
  chunkRows,
  draftCardRowGridClass,
  useCardGridColumnCount,
} from "@/components/homework/useCardGridColumnCount";

const PANEL_TRANSITION_MS = 300;

interface DraftTaskCardGridProps {
  tasks: DraftTask[];
  onUpdate: (id: string, patch: Partial<DraftTask>) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
  readOnly?: boolean;
}

export function DraftTaskCardGrid({
  tasks,
  onUpdate,
  onRemove,
  onAdd,
  readOnly = false,
}: DraftTaskCardGridProps) {
  const columnCount = useCardGridColumnCount();
  const rows = chunkRows(tasks, columnCount);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const prevCountRef = useRef(tasks.length);
  const pendingUserAddRef = useRef(false);

  useEffect(() => {
    if (readOnly) return;
    if (expandedTaskId && !tasks.some((t) => t.id === expandedTaskId)) {
      setExpandedTaskId(null);
    }
  }, [readOnly, tasks, expandedTaskId]);

  useEffect(() => {
    if (readOnly) return;
    const prev = prevCountRef.current;
    if (tasks.length > prev) {
      if (pendingUserAddRef.current && tasks.length === prev + 1) {
        const added = tasks[tasks.length - 1];
        if (added) setExpandedTaskId(added.id);
      } else {
        setExpandedTaskId(null);
      }
      pendingUserAddRef.current = false;
    } else if (tasks.length < prev) {
      setExpandedTaskId(null);
      pendingUserAddRef.current = false;
    } else if (!pendingUserAddRef.current) {
      const expandedStillPresent =
        expandedTaskId !== null &&
        tasks.some((t) => t.id === expandedTaskId);
      if (!expandedStillPresent) setExpandedTaskId(null);
    }
    prevCountRef.current = tasks.length;
  }, [readOnly, tasks.length, tasks, expandedTaskId]);

  const handleAdd = () => {
    pendingUserAddRef.current = true;
    onAdd();
  };

  if (readOnly) {
    return (
      <div className="space-y-3">
        {rows.map((rowTasks, rowIndex) => (
          <div key={rowIndex} className={draftCardRowGridClass}>
            {rowTasks.map((task) => (
              <div key={task.id} className="h-[160px] min-w-0">
                <DraftTaskCard
                  task={task}
                  readOnly
                  className="h-full w-full"
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }

  const lastRow = rows[rows.length - 1];
  const addTileInLastRow =
    lastRow !== undefined && lastRow.length < columnCount;

  return (
    <div className="space-y-3">
      {rows.map((rowTasks, rowIndex) => (
        <DraftTaskRowBand
          key={rowIndex}
          rowTasks={rowTasks}
          isLastRow={rowIndex === rows.length - 1}
          addTileInLastRow={rowIndex === rows.length - 1 && addTileInLastRow}
          expandedTaskId={expandedTaskId}
          onSelect={setExpandedTaskId}
          onUpdate={onUpdate}
          onRemove={(id) => {
            onRemove(id);
            if (expandedTaskId === id) setExpandedTaskId(null);
          }}
          onAdd={handleAdd}
        />
      ))}
      {!addTileInLastRow ? (
        <div className={draftCardRowGridClass}>
          <div className="h-[160px] min-w-0">
            <AddDraftTaskCard onClick={handleAdd} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DraftTaskRowBand({
  rowTasks,
  isLastRow,
  addTileInLastRow,
  expandedTaskId,
  onSelect,
  onUpdate,
  onRemove,
  onAdd,
}: {
  rowTasks: DraftTask[];
  isLastRow: boolean;
  addTileInLastRow: boolean;
  expandedTaskId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<DraftTask>) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
}) {
  const expandedInRow =
    expandedTaskId !== null &&
    rowTasks.some((t) => t.id === expandedTaskId);
  const expandedTask = rowTasks.find((t) => t.id === expandedTaskId);
  const [mountedTaskId, setMountedTaskId] = useState<string | null>(null);

  useEffect(() => {
    if (expandedInRow && expandedTaskId) {
      setMountedTaskId(expandedTaskId);
    }
  }, [expandedInRow, expandedTaskId]);

  return (
    <div className="space-y-3">
      <div className={draftCardRowGridClass}>
        {rowTasks.map((task) => (
          <div key={task.id} className="h-[160px] min-w-0">
            <DraftTaskCard
              task={task}
              selected={expandedTaskId === task.id}
              onSelect={() =>
                onSelect(expandedTaskId === task.id ? null : task.id)
              }
              className="h-full w-full"
            />
          </div>
        ))}
        {isLastRow && addTileInLastRow ? (
          <div className="h-[160px] min-w-0">
            <AddDraftTaskCard onClick={onAdd} />
          </div>
        ) : null}
      </div>
      {mountedTaskId && expandedTask ? (
        <DraftTaskEditInset
          task={expandedTask}
          open={expandedInRow}
          onChange={(patch) => onUpdate(expandedTask.id, patch)}
          onRemove={() => onRemove(expandedTask.id)}
          onClose={() => onSelect(null)}
          onExitComplete={() => setMountedTaskId(null)}
        />
      ) : null}
    </div>
  );
}

function DraftTaskEditInset({
  task,
  open,
  onChange,
  onRemove,
  onClose,
  onExitComplete,
}: {
  task: DraftTask;
  open: boolean;
  onChange: (patch: Partial<DraftTask>) => void;
  onRemove: () => void;
  onClose: () => void;
  onExitComplete?: () => void;
}) {
  const [renderPanel, setRenderPanel] = useState(open);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (open) {
      setRenderPanel(true);
      return;
    }
    setExpanded(false);
    if (!renderPanel) return;
    const id = window.setTimeout(() => {
      setRenderPanel(false);
      onExitComplete?.();
    }, PANEL_TRANSITION_MS);
    return () => window.clearTimeout(id);
  }, [open, renderPanel, onExitComplete]);

  useEffect(() => {
    if (!open || !renderPanel) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setExpanded(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      setExpanded(false);
    };
  }, [open, renderPanel, task.id]);

  return (
    <div
      className={
        expanded
          ? "grid min-w-0 grid-rows-[1fr] transition-[grid-template-rows] duration-300 ease-in-out"
          : "grid min-w-0 grid-rows-[0fr] transition-[grid-template-rows] duration-300 ease-in-out"
      }
      aria-hidden={!open && !expanded}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          className={
            expanded
              ? "opacity-100 translate-y-0 transition-[opacity,transform] duration-300 ease-out"
              : "opacity-0 -translate-y-1 transition-[opacity,transform] duration-300 ease-out"
          }
        >
          {renderPanel ? (
            <DraftTaskEditPanel
              key={task.id}
              task={task}
              onChange={onChange}
              onRemove={onRemove}
              onClose={onClose}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
