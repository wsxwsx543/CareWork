import { Modal } from "@/components/ui/Modal";
import { NewTaskEditor } from "@/components/homework/InPlaceEditForm";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";
import type { TaskCategory } from "@/types";

interface NewTaskModalProps {
  category: TaskCategory;
}

export function NewTaskModal({ category }: NewTaskModalProps) {
  const homework = useFocusedHomework();
  const closeModal = useDashboardStore((s) => s.closeModal);
  if (!homework) return null;
  return (
    <Modal
      open
      onClose={closeModal}
      title="Add task"
      maxWidthClass="max-w-[520px]"
    >
      <NewTaskEditor homework={homework} category={category} />
    </Modal>
  );
}
