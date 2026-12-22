import { useEffect } from "react";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";
import { PacketEditModal } from "@/components/homework/modals/PacketEditModal";
import { TaskEditModal } from "@/components/homework/modals/TaskEditModal";
import { NewTaskModal } from "@/components/homework/modals/NewTaskModal";
import { TaskDetailModal } from "@/components/homework/modals/TaskDetailModal";
import { CreateHomeworkModal } from "@/components/homework/modals/CreateHomeworkModal";
import { EvaluateModal } from "@/components/homework/modals/EvaluateModal";
import { IterateModal } from "@/components/homework/modals/IterateModal";
import { HomeworkPreviewModal } from "@/components/homework/modals/HomeworkPreviewModal";

/** Single mount point that renders whichever modal is active.
 *
 *  Card mode: create / evaluate / iterate / taskDetail render inline in
 *  CardHomeworkView; this host handles edits, previews, and non-card modals.
 */
export function ModalHost() {
  const uiDensity = useDashboardStore((s) => s.uiDensity);
  const activeModal = useDashboardStore((s) => s.activeModal);
  const phase = useDashboardStore((s) => s.phase);
  const focusedHomework = useFocusedHomework();
  const evaluateReviewTaskId = useDashboardStore(
    (s) => s.evaluateReviewTaskId,
  );
  const initEvaluateReviewTask = useDashboardStore(
    (s) => s.initEvaluateReviewTask,
  );

  const isCard = uiDensity === "card";

  useEffect(() => {
    if (!isCard) return;
    if (phase !== "evaluate") return;
    if (!focusedHomework) return;
    if (evaluateReviewTaskId) return;
    initEvaluateReviewTask(focusedHomework.id);
  }, [
    isCard,
    phase,
    focusedHomework,
    evaluateReviewTaskId,
    initEvaluateReviewTask,
  ]);

  if (!activeModal) return null;

  switch (activeModal.kind) {
    case "packetEdit":
      return <PacketEditModal />;
    case "taskEdit":
      return <TaskEditModal taskId={activeModal.taskId} />;
    case "newTask":
      return <NewTaskModal category={activeModal.category} />;
    case "taskDetail":
      if (isCard) return null;
      return <TaskDetailModal taskId={activeModal.taskId} />;
    case "create":
      if (isCard) return null;
      return <CreateHomeworkModal />;
    case "evaluate":
      if (isCard) return null;
      return <EvaluateModal />;
    case "iterate":
      if (isCard) return null;
      return <IterateModal />;
    case "homeworkPreview":
      return <HomeworkPreviewModal homeworkId={activeModal.homeworkId} />;
  }
}
