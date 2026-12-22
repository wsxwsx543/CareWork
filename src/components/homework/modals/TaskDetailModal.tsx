import { Modal } from "@/components/ui/Modal";
import { TaskDetailPanel } from "@/components/homework/TaskDetailPanel";
import { useDashboardStore } from "@/state/useDashboardStore";

interface TaskDetailModalProps {
  taskId: string;
}

export function TaskDetailModal({ taskId }: TaskDetailModalProps) {
  const closeModal = useDashboardStore((s) => s.closeModal);

  return (
    <Modal open onClose={closeModal} maxWidthClass="max-w-[640px]">
      <TaskDetailPanel taskId={taskId} onClose={closeModal} />
    </Modal>
  );
}
