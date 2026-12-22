import { Modal } from "@/components/ui/Modal";
import { PacketEditor } from "@/components/homework/InPlaceEditForm";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";

export function PacketEditModal() {
  const homework = useFocusedHomework();
  const closeModal = useDashboardStore((s) => s.closeModal);
  if (!homework) return null;
  return (
    <Modal
      open
      onClose={closeModal}
      title={`Edit homework — Hw No. ${String(homework.version).padStart(3, "0")}`}
      maxWidthClass="max-w-[560px]"
    >
      <PacketEditor homework={homework} />
      <div className="mt-3 flex justify-end">
        <button type="button" onClick={closeModal} className="btn-ghost">
          Close
        </button>
      </div>
    </Modal>
  );
}
