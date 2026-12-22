import { Modal } from "@/components/ui/Modal";
import { CreatePanel } from "@/components/homework/CreatePanel";
import { useDashboardStore } from "@/state/useDashboardStore";

export function CreateHomeworkModal() {
  const closeModal = useDashboardStore((s) => s.closeModal);
  const setPhase = useDashboardStore((s) => s.setPhase);
  return (
    <Modal
      open
      onClose={() => {
        setPhase(null);
        closeModal();
      }}
      title="Create homework"
      maxWidthClass="max-w-[720px]"
    >
      <CreatePanel />
    </Modal>
  );
}
