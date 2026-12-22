import { Modal } from "@/components/ui/Modal";
import { TaskEditor } from "@/components/homework/InPlaceEditForm";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";

interface TaskEditModalProps {
  taskId: string;
}

export function TaskEditModal({ taskId }: TaskEditModalProps) {
  const homework = useFocusedHomework();
  const closeModal = useDashboardStore((s) => s.closeModal);
  const task = homework?.tasks.find((t) => t.id === taskId);
  if (!homework || !task) return null;
  return (
    <Modal
      open
      onClose={closeModal}
      title="Edit task"
      maxWidthClass="max-w-[520px]"
    >
      <TaskEditor key={task.id} homework={homework} task={task} />
      <div className="mt-3 flex justify-end">
        <button type="button" onClick={closeModal} className="btn-ghost">
          Close
        </button>
      </div>
    </Modal>
  );
}
