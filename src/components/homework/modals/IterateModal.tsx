import { Modal } from "@/components/ui/Modal";
import { IteratePanel } from "@/components/homework/IteratePanel";
import { useDashboardStore } from "@/state/useDashboardStore";

export function IterateModal() {
  const closeModal = useDashboardStore((s) => s.closeModal);
  const setPhase = useDashboardStore((s) => s.setPhase);
  return (
    <Modal
      open
      onClose={() => {
        setPhase(null);
        closeModal();
      }}
      title="Review homework — Iterate"
      maxWidthClass="max-w-[820px]"
    >
      <IteratePanel />
    </Modal>
  );
}
