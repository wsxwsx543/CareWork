import { Modal } from "@/components/ui/Modal";
import { CardEvaluateWizard } from "@/components/homework/CardEvaluateWizard";
import {
  EvaluationChecklist,
} from "@/components/homework/EvaluationChecklist";
import { useIsCardUi } from "@/lib/uiDensity";
import { useDashboardStore } from "@/state/useDashboardStore";

export function EvaluateModal() {
  const closeModal = useDashboardStore((s) => s.closeModal);
  const setPhase = useDashboardStore((s) => s.setPhase);
  const isCard = useIsCardUi();

  const onClose = () => {
    setPhase(null);
    closeModal();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Review homework — Evaluate"
      maxWidthClass="max-w-[820px]"
    >
      {isCard ? <CardEvaluateWizard /> : <StandardEvaluateChecklist />}
    </Modal>
  );
}

function StandardEvaluateChecklist() {
  return (
    <div className="flex flex-col gap-4">
      <EvaluationChecklist />
    </div>
  );
}
