import { useEffect, useRef, useState } from "react";
import { applyActionsToComposer } from "@/lib/aiActions";
import {
  useCurrentHomework,
  useDashboardStore,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import type { CreateDraftSeed } from "@/types";
import {
  HomeworkComposer,
  type DraftTask,
  type ComposerValue,
} from "@/components/homework/HomeworkComposer";
import { DraftPacketButton } from "@/components/homework/DraftPacketButton";
import { Instruction } from "@/components/ui/Instruction";
import { mergeAiDraftIntoComposer } from "@/lib/mergeComposerDraft";
import { useIsCardUi, useIsConciseUi } from "@/lib/uiDensity";

function defaultDue(): string {
  const d = new Date();
  d.setDate(d.getDate() + 28);
  return d.toISOString().slice(0, 10);
}

const emptyTasks: DraftTask[] = [
  {
    id: "1",
    title: "",
    category: "medication",
    frequency: "",
    learningMaterial: "",
    expectedLogFormat: "checkbox",
  },
];

function seedToValue(seed: CreateDraftSeed): ComposerValue {
  return {
    title: seed.title,
    summary: seed.summary,
    clinicianNote: seed.clinicianNote ?? "",
    dueAt: seed.dueAt,
    tasks:
      seed.tasks.length > 0
        ? seed.tasks.map((t, i) => ({
            id: String(i + 1),
            title: t.title,
            category: t.category,
            frequency: t.frequency,
            learningMaterial: t.learningMaterial,
            detail: t.detail,
            explanation: t.explanation,
            expectedLogFormat: t.expectedLogFormat ?? "checkbox",
          }))
        : emptyTasks,
  };
}

export function CreatePanel() {
  const isConcise = useIsConciseUi();
  const isCard = useIsCardUi();
  const patient = useSelectedPatient();
  const current = useCurrentHomework();
  const createAndAssignHomework = useDashboardStore((s) => s.createAndAssignHomework);
  const setPhase = useDashboardStore((s) => s.setPhase);
  const createDraftSeed = useDashboardStore((s) => s.createDraftSeed);
  const clearDraftSeeds = useDashboardStore((s) => s.clearDraftSeeds);
  const setCreateFlow = useDashboardStore((s) => s.setCreateFlow);
  const setDraftComposerSnapshot = useDashboardStore((s) => s.setDraftComposerSnapshot);
  const endComposerDraftSession = useDashboardStore((s) => s.endComposerDraftSession);
  const createDraftActionRequest = useDashboardStore(
    (s) => s.createDraftActionRequest,
  );
  const createDraftRestoreRequest = useDashboardStore(
    (s) => s.createDraftRestoreRequest,
  );

  const [value, setValue] = useState<ComposerValue>({
    title: "",
    summary: "",
    clinicianNote: "",
    dueAt: defaultDue(),
    tasks: emptyTasks,
  });

  useEffect(() => {
    if (!createDraftSeed) return;
    const seeded = seedToValue(createDraftSeed);
    setValue((prev) => mergeAiDraftIntoComposer(prev, seeded));
    clearDraftSeeds();
  }, [createDraftSeed, clearDraftSeeds]);

  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    setDraftComposerSnapshot(value);
  }, [value, setDraftComposerSnapshot]);

  useEffect(() => {
    const req = createDraftActionRequest;
    if (!req) return;
    const before = JSON.parse(JSON.stringify(valueRef.current)) as ComposerValue;
    const result = applyActionsToComposer(valueRef.current, req.actions);
    setValue(result.composer);
    useDashboardStore.setState((state) => {
      const patch: Parameters<typeof useDashboardStore.setState>[0] = {
        createDraftActionRequest: null,
      };
      if (req.messageId) {
        patch.draftApplyByMessageId = {
          ...state.draftApplyByMessageId,
          [req.messageId]: {
            target: "create",
            applied: result.applied,
            skipped: result.skipped,
            snapshot: before,
            undone: false,
          },
        };
      }
      return patch;
    });
  }, [createDraftActionRequest?.nonce]);

  useEffect(() => {
    const req = createDraftRestoreRequest;
    if (!req) return;
    setValue(req.snapshot);
    useDashboardStore.setState({ createDraftRestoreRequest: null });
  }, [createDraftRestoreRequest?.nonce]);

  const filledTasks = value.tasks.filter((t) => t.title.trim());
  const canSave = Boolean(patient && value.title.trim() && filledTasks.length > 0);

  const handleAssign = () => {
    if (!patient || !canSave) return;
    createAndAssignHomework({
      patientId: patient.id,
      title: value.title.trim(),
      summary: value.summary.trim(),
      clinicianNote: value.clinicianNote?.trim() || undefined,
      dueAt: value.dueAt,
      tasks: filledTasks.map((t) => ({
        title: t.title.trim(),
        category: t.category,
        frequency: t.frequency?.trim() || undefined,
        learningMaterial: t.learningMaterial?.trim() || undefined,
        detail: t.detail?.trim(),
        explanation: t.explanation?.trim() || undefined,
        expectedLogFormat: t.expectedLogFormat,
      })),
    });
    endComposerDraftSession();
    setPhase(null);
    setValue({
      title: "",
      summary: "",
      clinicianNote: "",
      dueAt: defaultDue(),
      tasks: emptyTasks,
    });
  };

  const submitRef = useRef(handleAssign);
  submitRef.current = handleAssign;
  const submitLabel = "Assign";
  const submitHint = canSave
    ? submitLabel
    : "Add a title and at least one task to assign.";
  useEffect(() => {
    setCreateFlow({
      canSubmit: canSave,
      submitLabel,
      submitHint,
      onSubmit: () => submitRef.current(),
    });
    return () => setCreateFlow(null);
  }, [canSave, submitLabel, submitHint, setCreateFlow]);

  return (
    <div className="flex h-full flex-col">
      <header className="pb-4">
        <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
          <div className="smallcaps">Phase · Create</div>
          <DraftPacketButton
            defaultDueAt={value.dueAt}
            onApply={(next) =>
              setValue((prev) => mergeAiDraftIntoComposer(prev, next))
            }
          />
        </div>
        {current ? (
          <Instruction className="mt-1">
            — assigning will archive No.{" "}
            <span className="font-mono not-italic">
              {String(current.version).padStart(3, "0")}
            </span>{" "}
            ({current.title}).
          </Instruction>
        ) : !isConcise ? (
          <Instruction className="mt-1">
            — this will be the patient's first homework.
          </Instruction>
        ) : null}
      </header>

      <div className="flex-1 overflow-y-auto pr-1 pb-4">
        <HomeworkComposer
          value={value}
          onChange={setValue}
          showClinicianNote
          taskLayout={isCard ? "cards" : "list"}
        />
        {!isConcise ? (
          <Instruction className="mt-6">
            Tip — use <em>Draft entire homework with AI</em> above, or ask the copilot
            for finer guidance like <em>"suggest a tai-chi titration plan."</em>
          </Instruction>
        ) : null}
      </div>

      <div className="pt-2">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
          {filledTasks.length} task{filledTasks.length === 1 ? "" : "s"} ·{" "}
          {new Set(filledTasks.map((t) => t.category)).size} sections
        </span>
      </div>
    </div>
  );
}
