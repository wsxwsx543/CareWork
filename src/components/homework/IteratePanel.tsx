import { useEffect } from "react";
import {
  IterateAnchoredSection,
  IterateControllerProvider,
  IterateWorkspaceSection,
} from "@/components/homework/iterateController";
import { useDashboardStore } from "@/state/useDashboardStore";

function IterateWorkspaceTargetSync() {
  const setIterateEditTarget = useDashboardStore((s) => s.setIterateEditTarget);

  useEffect(() => {
    setIterateEditTarget("workspace");
    return () => setIterateEditTarget(null);
  }, [setIterateEditTarget]);

  return null;
}

/** Stacked iterate UI for ComposerRail and modals. */
export function IteratePanel() {
  return (
    <IterateControllerProvider>
      <IterateWorkspaceTargetSync />
      <div className="flex h-full flex-col">
        <div className="flex-1 overflow-y-auto pr-1">
          <IterateAnchoredSection />
          <div className="mt-5">
            <IterateWorkspaceSection />
          </div>
        </div>
      </div>
    </IterateControllerProvider>
  );
}
