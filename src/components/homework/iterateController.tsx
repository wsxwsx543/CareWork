import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import type { IconName } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { DraftPacketButton } from "@/components/homework/DraftPacketButton";
import { RefineHomeworkAiButton } from "@/components/homework/RefineHomeworkAiButton";
import { DiffSummaryAiButton } from "@/components/homework/DiffSummaryAiButton";
import { useIsCardUi, useIsConciseUi } from "@/lib/uiDensity";
import { iterationMeta } from "@/lib/iteration";
import { categoryMeta } from "@/lib/categories";
import { applyActionsToComposer } from "@/lib/aiActions";
import { useDragSource } from "@/lib/dragToAi";
import { mergeAiDraftIntoComposer } from "@/lib/mergeComposerDraft";
import { buildActionContext, logUserAction } from "@/lib/userActionLog";
import { CategoryGlyph } from "@/components/homework/CategoryIcon";
import {
  HomeworkComposer,
  type ComposerValue,
  type DraftTask,
} from "@/components/homework/HomeworkComposer";
import {
  useCurrentHomework,
  useDashboardStore,
  useHomeworkForSelectedPatient,
  useSelectedPatient,
  type IterateMode,
} from "@/state/useDashboardStore";
import type { Homework, HomeworkTask, TaskCategory } from "@/types";
import type {
  IterationSuggestion,
  IterationTaskChange,
} from "@/lib/iterationSuggestion";

export type { IterateMode };

let counter = 500;
function nextId() {
  return `iter_${++counter}`;
}

function defaultDue(): string {
  const d = new Date();
  d.setDate(d.getDate() + 28);
  return d.toISOString().slice(0, 10);
}

function tasksFromHomework(hw: Homework): DraftTask[] {
  return hw.tasks.map((t) => ({
    id: nextId(),
    title: t.title,
    category: t.category as TaskCategory,
    frequency: t.frequency,
    learningMaterial: t.learningMaterial,
    detail: t.detail,
    explanation: t.explanation,
    expectedLogFormat: t.expectedLogFormat,
  }));
}

// ─────────── Rich diff data model ───────────
// Computed each render in `IterateControllerContext`; consumed by `DiffSummary`
// below. Compares the active homework against the in-progress composer so the
// clinician can see exactly what is changing for the next homework.

export type HeaderField = "title" | "summary" | "clinicianNote" | "dueAt";
export type TaskField =
  | "category"
  | "frequency"
  | "learningMaterial"
  | "detail"
  | "explanation";

export interface HeaderChange {
  field: HeaderField;
  before: string;
  after: string;
}

export interface DiffTaskAdded {
  title: string;
  category: TaskCategory;
  detail?: string;
  explanation?: string;
}

export interface DiffTaskRemoved {
  title: string;
  category: TaskCategory;
}

export interface DiffTaskModified {
  title: string;
  category: TaskCategory;
  changes: { field: TaskField; before: string; after: string }[];
}

export interface HomeworkDiff {
  headerChanges: HeaderChange[];
  added: DiffTaskAdded[];
  removed: DiffTaskRemoved[];
  modified: DiffTaskModified[];
  unchanged: number;
}

export interface IterateControllerValue {
  current: Homework;
  displayHomework: Homework;
  mode: IterateMode;
  iterationNote: string;
  setIterationNote: (v: string) => void;
  composer: ComposerValue;
  setComposer: (v: ComposerValue | ((prev: ComposerValue) => ComposerValue)) => void;
  revertSourceId: string | null;
  revertSource: Homework | null;
  history: Homework[];
  seededFromHandoff: boolean;
  dismissHandoffHint: () => void;
  handleModeChange: (m: IterateMode) => void;
  applySuggestion: (s: IterationSuggestion) => void;
  setRevertSourceId: (id: string) => void;
  diff: HomeworkDiff;
  referenceSwapDirection: "right" | "left";
}

const IterateControllerContext = createContext<IterateControllerValue | null>(
  null,
);

export function useIterateController(): IterateControllerValue {
  const ctx = useContext(IterateControllerContext);
  if (!ctx) {
    throw new Error("useIterateController must be used within IterateControllerProvider");
  }
  return ctx;
}

export function IterateControllerProvider({ children }: { children: ReactNode }) {
  const current = useCurrentHomework();
  const history = useHomeworkForSelectedPatient();
  const refineHomework = useDashboardStore((s) => s.refineHomework);
  const pivotHomework = useDashboardStore((s) => s.pivotHomework);
  const revertToHomework = useDashboardStore((s) => s.revertToHomework);
  const setPhase = useDashboardStore((s) => s.setPhase);
  const iterateDraftSeed = useDashboardStore((s) => s.iterateDraftSeed);
  const clearDraftSeeds = useDashboardStore((s) => s.clearDraftSeeds);
  const setHistoryOpen = useDashboardStore((s) => s.setHistoryOpen);
  const setIterateFlow = useDashboardStore((s) => s.setIterateFlow);
  const mode = useDashboardStore((s) => s.iterateMode) ?? "refine";
  const setIterateMode = useDashboardStore((s) => s.setIterateMode);
  const revertSourceId = useDashboardStore((s) => s.iterateRevertSourceId);
  const setIterateRevertSourceId = useDashboardStore(
    (s) => s.setIterateRevertSourceId,
  );
  const setDraftComposerSnapshot = useDashboardStore((s) => s.setDraftComposerSnapshot);
  const endComposerDraftSession = useDashboardStore((s) => s.endComposerDraftSession);
  const setIterateReferenceHomeworkId = useDashboardStore(
    (s) => s.setIterateReferenceHomeworkId,
  );
  const iterateDraftActionRequest = useDashboardStore(
    (s) => s.iterateDraftActionRequest,
  );
  const iterateDraftRestoreRequest = useDashboardStore(
    (s) => s.iterateDraftRestoreRequest,
  );

  const [iterationNote, setIterationNote] = useState("");
  const [composer, setComposer] = useState<ComposerValue>(() => ({
    title: "",
    summary: "",
    clinicianNote: "",
    dueAt: defaultDue(),
    tasks: [],
  }));
  const [seededFromHandoff, setSeededFromHandoff] = useState(false);
  const composerRef = useRef(composer);
  composerRef.current = composer;
  const skipModeSyncRef = useRef(false);
  const didFoldHistoryOnIterateMountRef = useRef(false);
  const prevDisplayIdRef = useRef<string | undefined>(undefined);
  const prevDisplayVersionRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (didFoldHistoryOnIterateMountRef.current) return;
    didFoldHistoryOnIterateMountRef.current = true;
    setHistoryOpen(false);
  }, [setHistoryOpen]);

  useEffect(() => {
    setDraftComposerSnapshot(composer);
  }, [composer, setDraftComposerSnapshot]);

  useEffect(() => {
    const req = iterateDraftActionRequest;
    if (!req) return;
    const before = JSON.parse(JSON.stringify(composerRef.current)) as ComposerValue;
    const result = applyActionsToComposer(composerRef.current, req.actions);
    setComposer(result.composer);
    useDashboardStore.setState((state) => {
      const patch: Parameters<typeof useDashboardStore.setState>[0] = {
        iterateDraftActionRequest: null,
      };
      if (req.messageId) {
        patch.draftApplyByMessageId = {
          ...state.draftApplyByMessageId,
          [req.messageId]: {
            target: "iterate",
            applied: result.applied,
            skipped: result.skipped,
            snapshot: before,
            undone: false,
          },
        };
      }
      return patch;
    });
  }, [iterateDraftActionRequest?.nonce]);

  useEffect(() => {
    const req = iterateDraftRestoreRequest;
    if (!req) return;
    setComposer(req.snapshot);
    useDashboardStore.setState({ iterateDraftRestoreRequest: null });
  }, [iterateDraftRestoreRequest?.nonce]);

  useEffect(() => {
    if (!iterateDraftSeed) return;
    skipModeSyncRef.current = true;
    setIterateMode(iterateDraftSeed.mode);
    setSeededFromHandoff(iterateDraftSeed.source === "handoff");
    if (iterateDraftSeed.iterationNote) {
      setIterationNote(iterateDraftSeed.iterationNote);
    }
    if (iterateDraftSeed.revertSourceId) {
      setIterateRevertSourceId(iterateDraftSeed.revertSourceId);
    }
    const c = iterateDraftSeed.composer;
    const baselineTitles =
      iterateDraftSeed.mode === "refine" && current
        ? current.tasks.map((t) => t.title)
        : [];
    setComposer((prev) =>
      mergeAiDraftIntoComposer(
        prev,
        {
          title: c.title,
          summary: c.summary,
          clinicianNote: c.clinicianNote ?? "",
          dueAt: c.dueAt,
          tasks:
            c.tasks.length > 0
              ? c.tasks.map((t) => ({
                  id: nextId(),
                  title: t.title,
                  category: t.category,
                  frequency: t.frequency,
                  learningMaterial: t.learningMaterial,
                  detail: t.detail,
                  explanation: t.explanation,
                  expectedLogFormat: t.expectedLogFormat,
                }))
              : [
                  {
                    id: nextId(),
                    title: "",
                    category: "medication",
                    frequency: "",
                    learningMaterial: "",
                  },
                ],
        },
        { baselineTitles },
      ),
    );
    clearDraftSeeds();
  }, [iterateDraftSeed, clearDraftSeeds]);

  const currentId = current?.id;
  useEffect(() => {
    if (!current) return;
    if (skipModeSyncRef.current) {
      skipModeSyncRef.current = false;
      return;
    }
    if (mode === "refine") {
      setComposer({
        title: current.title,
        summary: current.summary,
        clinicianNote: current.clinicianNote ?? "",
        dueAt: defaultDue(),
        tasks: tasksFromHomework(current),
      });
    } else if (mode === "pivot") {
      setComposer({
        title: "",
        summary: "",
        clinicianNote: "",
        dueAt: defaultDue(),
        tasks: [
          {
            id: nextId(),
            title: "",
            category: "medication",
            frequency: "",
            learningMaterial: "",
          },
        ],
      });
    }
    // Revert source is set via ModePicker (cleared on enter), history, or tabs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, currentId]);

  const revertSource = useMemo(
    () => history.find((h) => h.id === revertSourceId) ?? null,
    [history, revertSourceId],
  );

  const displayHomework = useMemo(() => {
    if (!current) return null;
    if (mode === "revert" && revertSourceId && revertSource) return revertSource;
    return current;
  }, [current, mode, revertSourceId, revertSource]);

  useEffect(() => {
    setIterateReferenceHomeworkId(displayHomework?.id ?? null);
  }, [displayHomework?.id, setIterateReferenceHomeworkId]);

  useEffect(
    () => () => setIterateReferenceHomeworkId(null),
    [setIterateReferenceHomeworkId],
  );

  const referenceSwapDirection: "right" | "left" = useMemo(() => {
    if (!displayHomework) return "right";
    if (prevDisplayIdRef.current === displayHomework.id) return "right";
    if (prevDisplayVersionRef.current === undefined) return "right";
    return displayHomework.version >= prevDisplayVersionRef.current
      ? "right"
      : "left";
  }, [displayHomework?.id, displayHomework?.version]);

  useEffect(() => {
    if (!displayHomework) return;
    prevDisplayVersionRef.current = displayHomework.version;
    prevDisplayIdRef.current = displayHomework.id;
  }, [displayHomework?.id, displayHomework?.version]);

  const diff = useMemo<HomeworkDiff>(() => {
    if (!current) {
      return {
        headerChanges: [],
        added: [],
        removed: [],
        modified: [],
        unchanged: 0,
      };
    }
    if (mode === "revert") {
      if (!revertSource) {
        return {
          headerChanges: [],
          added: [],
          removed: [],
          modified: [],
          unchanged: 0,
        };
      }
      return diffHomework(current, composerFromHomework(revertSource));
    }
    return diffHomework(current, composer);
  }, [current, composer, mode, revertSource]);

  const canSubmit = useMemo(() => {
    if (!current) return false;
    if (mode === "refine" || mode === "pivot") {
      return Boolean(
        composer.title.trim() && composer.tasks.some((t) => t.title.trim()),
      );
    }
    if (mode === "revert") return Boolean(revertSource);
    return false;
  }, [current, mode, composer, revertSource]);

  const handleSubmit = useCallback(() => {
    if (!current || !canSubmit) return;
    if (mode === "refine") {
      refineHomework(current.id, {
        title: composer.title.trim(),
        summary: composer.summary.trim(),
        dueAt: composer.dueAt,
        iterationNote: iterationNote.trim() || undefined,
        tasks: composer.tasks
          .filter((t) => t.title.trim())
          .map((t) => ({
            title: t.title.trim(),
            category: t.category,
            frequency: t.frequency?.trim() || undefined,
            learningMaterial: t.learningMaterial?.trim() || undefined,
            detail: t.detail?.trim(),
            explanation: t.explanation?.trim() || undefined,
            expectedLogFormat: t.expectedLogFormat,
          })),
      });
    } else if (mode === "pivot") {
      pivotHomework(current.id, {
        patientId: current.patientId,
        title: composer.title.trim(),
        summary: composer.summary.trim(),
        clinicianNote: composer.clinicianNote?.trim() || undefined,
        dueAt: composer.dueAt,
        iterationNote: iterationNote.trim() || undefined,
        tasks: composer.tasks
          .filter((t) => t.title.trim())
          .map((t) => ({
            title: t.title.trim(),
            category: t.category,
            frequency: t.frequency?.trim() || undefined,
            learningMaterial: t.learningMaterial?.trim() || undefined,
            detail: t.detail?.trim(),
            explanation: t.explanation?.trim() || undefined,
            expectedLogFormat: t.expectedLogFormat,
          })),
      });
    } else if (mode === "revert" && revertSource) {
      revertToHomework(
        current.id,
        revertSource.id,
        iterationNote.trim() || undefined,
      );
    }
    setIterationNote("");
    endComposerDraftSession();
    setPhase(null);
    setHistoryOpen(false);
  }, [
    canSubmit,
    current,
    mode,
    composer,
    iterationNote,
    revertSource,
    refineHomework,
    pivotHomework,
    revertToHomework,
    endComposerDraftSession,
    setPhase,
    setHistoryOpen,
  ]);

  const submitHint = useMemo(() => {
    if (!current) return "";
    if (mode === "refine")
      return `Will archive v${current.version} and assign v${current.version + 1}.`;
    if (mode === "pivot")
      return `Will archive v${current.version} and start a new direction.`;
    if (revertSource)
      return `Will reuse v${revertSource.version} as the new active homework.`;
    return "Pick a homework to reuse.";
  }, [current, mode, revertSource]);

  const submitLabel = "Assign";

  const submitRef = useRef(handleSubmit);
  submitRef.current = handleSubmit;

  useEffect(() => {
    if (!current) {
      setIterateFlow(null);
      return;
    }
    setIterateFlow({
      canSubmit,
      submitLabel,
      submitHint,
      onSubmit: () => submitRef.current(),
    });
    return () => setIterateFlow(null);
  }, [current, canSubmit, submitLabel, submitHint, setIterateFlow]);

  const applySuggestion = useCallback(
    (s: IterationSuggestion) => {
      if (!current) return;
      skipModeSyncRef.current = true;
      setIterateMode(s.recommendedMode);
      if (s.rationale) setIterationNote(s.rationale);
      if (s.recommendedMode === "revert") {
        setIterateRevertSourceId(null);
        return;
      }
      const draftTasks = buildDraftTasksFromSuggestion(current, s.taskChanges);
      const baselineTitles =
        s.recommendedMode === "refine"
          ? current.tasks.map((t) => t.title)
          : [];
      setComposer((prev) =>
        mergeAiDraftIntoComposer(
          prev,
          {
            title:
              s.recommendedMode === "refine"
                ? prev.title || current.title
                : prev.title,
            summary:
              s.recommendedMode === "refine"
                ? prev.summary || current.summary
                : prev.summary,
            clinicianNote: prev.clinicianNote,
            dueAt: prev.dueAt || defaultDue(),
            tasks:
              draftTasks.length > 0
                ? draftTasks
                : [
                    {
                      id: nextId(),
                      title: "",
                      category: "medication",
                      frequency: "",
                      learningMaterial: "",
                    },
                  ],
          },
          { baselineTitles },
        ),
      );
    },
    [current, setIterateMode, setIterateRevertSourceId],
  );

  const handleModeChange = useCallback(
    (m: IterateMode) => {
      setIterateMode(m);
      if (m === "revert") {
        setIterateRevertSourceId(null);
        setHistoryOpen(true);
      }
    },
    [setIterateMode, setIterateRevertSourceId, setHistoryOpen],
  );

  if (!current || !displayHomework) {
    return <IterateEmptyState />;
  }

  const value: IterateControllerValue = {
    current,
    displayHomework,
    mode,
    iterationNote,
    setIterationNote,
    composer,
    setComposer,
    revertSourceId,
    revertSource,
    history: history.filter((h) => h.id !== current.id),
    seededFromHandoff,
    dismissHandoffHint: () => setSeededFromHandoff(false),
    handleModeChange,
    applySuggestion,
    setRevertSourceId: setIterateRevertSourceId,
    diff,
    referenceSwapDirection,
  };

  return (
    <IterateControllerContext.Provider value={value}>
      {children}
    </IterateControllerContext.Provider>
  );
}

function IterateEmptyState() {
  const isConcise = useIsConciseUi();
  return (
    <div className="flex h-full items-center justify-center border-y border-rule p-6">
      {!isConcise ? (
        <Instruction className="justify-center text-center text-[13.5px]">
          Assign a homework first — there is nothing to iterate yet.
        </Instruction>
      ) : (
        <p className="text-center font-serif italic text-[13px] text-ink-3">
          No homework to iterate yet.
        </p>
      )}
    </div>
  );
}

function composerFromHomework(hw: Homework): ComposerValue {
  return {
    title: hw.title,
    summary: hw.summary,
    clinicianNote: hw.clinicianNote ?? "",
    dueAt: hw.dueAt,
    tasks: tasksFromHomework(hw),
  };
}

export function IterateAnchoredSection() {
  const { current, mode, handleModeChange } = useIterateController();

  return (
    <>
      <ModePicker mode={mode} onChange={handleModeChange} />
      <div className="mt-4">
        <IterationSuggestionCard homework={current} />
      </div>
    </>
  );
}

export function IterateWorkspaceSection() {
  const isCard = useIsCardUi();
  const isConcise = useIsConciseUi();
  const patient = useSelectedPatient();
  const {
    current,
    mode,
    iterationNote,
    setIterationNote,
    composer,
    setComposer,
    revertSourceId,
    revertSource,
    history,
    seededFromHandoff,
    dismissHandoffHint,
    setRevertSourceId,
    diff,
  } = useIterateController();

  const packetDrag = useDragSource({
    kind: "packet",
    id: current.id,
    label: current.title,
    excerpt: current.summary,
  });
  const iterationNoteDrag = useDragSource({
    kind: "iteration_note",
    id: `iterate-note-${current.id}`,
    label: "Why this iteration?",
    excerpt: iterationNote,
  });

  return (
    <>
      <header
        {...packetDrag}
        className={clsx(
          "pb-4",
          packetDrag.draggable && "cursor-grab active:cursor-grabbing",
        )}
      >
        <div className="smallcaps">Phase · Iterate</div>
        <h2 className="mt-1 font-serif text-[22px] font-medium text-ink">
          Plan the next homework
        </h2>
        <Instruction className="mt-1">
          — iterating from No.{" "}
          <span className="font-mono not-italic">
            {String(current.version).padStart(3, "0")}
          </span>{" "}
          ({current.title}). Choose how it relates.
        </Instruction>
        {seededFromHandoff ? (
          <div className="mt-2 flex items-start gap-1.5 rounded-md border border-accent/35 bg-accent/10 px-2 py-1.5">
            <Icon name="ai" size={11} className="mt-0.5 shrink-0 text-[#8a3b2b]" />
            <span className="font-serif text-[12px] leading-snug text-ink-2">
              Seeded from the visit handoff — review the tasks below; drops are
              removed, adjusts are flagged in their detail.
            </span>
            <button
              type="button"
              onClick={dismissHandoffHint}
              className="ml-auto shrink-0 text-ink-3 hover:text-ink"
              aria-label="Dismiss handoff hint"
            >
              <Icon name="x" size={10} />
            </button>
          </div>
        ) : null}
      </header>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-2">
          <label className="smallcaps">Why this iteration?</label>
          {mode === "refine" ? (
            <RefineHomeworkAiButton
              current={current}
              iterationNote={iterationNote}
              defaultDueAt={composer.dueAt || current.dueAt}
              onApply={(next) => {
                setComposer((prev) =>
                  mergeAiDraftIntoComposer(prev, next, {
                    baselineTitles: current.tasks.map((t) => t.title),
                  }),
                );
                if (!iterationNote.trim() && next.summary) {
                  setIterationNote(next.summary);
                }
              }}
            />
          ) : mode === "pivot" ? (
            <DraftPacketButton
              defaultDueAt={composer.dueAt || defaultDue()}
              onApply={(next) =>
                setComposer((prev) => mergeAiDraftIntoComposer(prev, next))
              }
            />
          ) : null}
        </div>
        <div
          {...iterationNoteDrag}
          className={clsx(
            iterationNoteDrag.draggable && "cursor-grab active:cursor-grabbing",
          )}
        >
        <textarea
          value={iterationNote}
          onChange={(e) => setIterationNote(e.target.value)}
          rows={2}
          placeholder={
            mode === "refine"
              ? "e.g. Symptoms creeping up — add 4 PM dose and start tai chi."
              : mode === "pivot"
              ? "e.g. Pivoting to sleep-focused trial; reassess in 2 weeks."
              : "e.g. The pivot didn't help — going back to the prior stable plan."
          }
          className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1.5 font-serif italic text-[13.5px] text-ink-2 placeholder:text-ink-3 outline-none focus:border-ink"
        />
        </div>

        {mode !== "revert" ? (
          <DiffSummary
            previous={current}
            diff={diff}
            mode={mode}
            composerTitle={composer.title || ""}
            onSummarize={setIterationNote}
          />
        ) : null}
      </div>

      {mode === "revert" ? (
        <>
          <RevertPicker
            history={history}
            currentSourceId={revertSourceId}
            onPick={setRevertSourceId}
          />
          <DiffSummary
            previous={current}
            diff={diff}
            mode={mode}
            composerTitle={revertSource?.title || ""}
            onSummarize={setIterationNote}
          />
          {revertSource ? (
            <div className="mt-6">
              <div className="smallcaps mb-3">Will reassign</div>
              <Instruction as="div" className="mb-3">
                — Tasks reset to &quot;Not started&quot; and outcomes cleared on
                assign.
              </Instruction>
              <HomeworkComposer
                readOnly
                value={composerFromHomework(revertSource)}
                onChange={() => {}}
                showClinicianNote={Boolean(revertSource.clinicianNote)}
                taskLayout={isCard ? "cards" : "list"}
              />
            </div>
          ) : null}
        </>
      ) : (
        <div className="mt-6">
          <HomeworkComposer
            value={composer}
            onChange={setComposer}
            showClinicianNote={mode === "pivot"}
            taskLayout={isCard ? "cards" : "list"}
            titlePlaceholder={
              mode === "refine"
                ? `Refine the title for No. ${String(current.version + 1).padStart(3, "0")}…`
                : "Title for a new direction…"
            }
          />
        </div>
      )}

      <Instruction as="div" className={clsx("pt-4", !isConcise && "pb-2")}>
        — Caring for {patient?.name}.
      </Instruction>
    </>
  );
}

function ModePicker({
  mode,
  onChange,
}: {
  mode: IterateMode;
  onChange: (m: IterateMode) => void;
}) {
  const opts: { id: IterateMode; title: string; sub: string; icon: IconName }[] =
    [
      {
        id: "refine",
        title: "Refine",
        sub: "Improve the current homework",
        icon: "edit",
      },
      {
        id: "pivot",
        title: "New Homework",
        sub: "Start a new homework direction",
        icon: "plus",
      },
      {
        id: "revert",
        title: "Reuse Previous Homework",
        sub: "Switch back to a previous homework",
        icon: "link",
      },
    ];
  return (
    <div
      className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3"
      role="group"
      aria-label="Iteration mode"
      data-tour="iterate-modes"
    >
      {opts.map((o) => {
        const active = mode === o.id;
        return (
          <button
            key={o.id}
            type="button"
            data-track-action={`iterate.mode.${o.id}`}
            onClick={() => onChange(o.id)}
            title={o.sub}
            aria-pressed={active}
            className={clsx(
              "flex flex-col items-start gap-1.5 rounded-md border px-4 py-3 text-left transition",
              active
                ? "border-ink bg-ink text-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                : "border-rule bg-paper text-ink-2 hover:border-ink hover:bg-paper-2 hover:text-ink",
            )}
          >
            <span className="flex items-center gap-2">
              <Icon
                name={o.icon}
                size={16}
                className={active ? "text-paper" : "text-ink-3"}
              />
              <span
                className={clsx(
                  "font-serif text-[13px] font-medium leading-snug sm:text-[15px]",
                  active ? "text-paper" : "text-ink",
                )}
              >
                {o.title}
              </span>
            </span>
            <span
              className={clsx(
                "pl-6 font-serif text-[11.5px] italic leading-snug",
                active ? "text-paper/80" : "text-ink-3",
              )}
            >
              {o.sub}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const HEADER_FIELD_LABEL: Record<HeaderField, string> = {
  title: "Title",
  summary: "Summary",
  clinicianNote: "Clinician note",
  dueAt: "Due date",
};

const TASK_FIELD_LABEL: Record<TaskField, string> = {
  category: "Category",
  frequency: "Frequency",
  learningMaterial: "Learning material",
  detail: "Detail",
  explanation: "Why this task",
};

function formatTaskFieldValue(field: TaskField, value: string): string {
  if (!value.trim()) return "—";
  if (field === "category") return categoryMeta(value as TaskCategory).label;
  return value;
}

function formatHeaderValue(value: string): string {
  if (!value.trim()) return "—";
  return value;
}

function formatDiffExcerpt(diff: HomeworkDiff): string {
  const parts: string[] = [];
  for (const h of diff.headerChanges) {
    parts.push(`${h.field}: ${h.before} → ${h.after}`);
  }
  for (const a of diff.added) parts.push(`+ ${a.title}`);
  for (const r of diff.removed) parts.push(`− ${r.title}`);
  for (const m of diff.modified) parts.push(`~ ${m.title}`);
  return parts.join("; ");
}

const DIFF_SUMMARY_LABEL: Record<IterateMode, string> = {
  refine: "Refinement diff",
  pivot: "New homework diff",
  revert: "Reuse diff",
};

function DiffSummary({
  previous,
  diff,
  mode,
  composerTitle,
  onSummarize,
}: {
  previous: Homework;
  diff: HomeworkDiff;
  mode: IterateMode;
  composerTitle: string;
  onSummarize: (text: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const summaryLabel = DIFF_SUMMARY_LABEL[mode];
  const diffDrag = useDragSource({
    kind: "packet",
    id: previous.id,
    label: summaryLabel,
    excerpt: formatDiffExcerpt(diff),
  });

  const totalChanges =
    diff.headerChanges.length +
    diff.added.length +
    diff.removed.length +
    diff.modified.length;
  if (totalChanges === 0 && diff.unchanged === 0) return null;
  const prevLabel = `No. ${String(previous.version).padStart(3, "0")}`;

  return (
    <section
      {...diffDrag}
      className={clsx(
        "mt-4 rounded-md border border-rule bg-paper-2/40 p-3 space-y-3",
        diffDrag.draggable && "cursor-grab active:cursor-grabbing",
      )}
      aria-label="Refinement diff"
    >
      {/* ── Headline + running totals ─────────────────────────────────── */}
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 text-left hover:text-ink"
          aria-expanded={expanded}
        >
          <Icon
            name={expanded ? "chevron-down" : "chevron-right"}
            size={12}
            className="text-ink-3"
          />
          <span className="smallcaps-ink">{summaryLabel}</span>
        </button>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
            vs {prevLabel}
          </span>
          <DiffSummaryAiButton
            previous={previous}
            composerTitle={composerTitle}
            diff={diff}
            onApply={onSummarize}
          />
        </div>
      </header>
      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11.5px] tabular-nums text-ink-2">
        <span>+ {diff.added.length} added</span>
        <span>− {diff.removed.length} removed</span>
        <span>~ {diff.modified.length} modified</span>
        <span className="text-ink-3">= {diff.unchanged} kept</span>
        {diff.headerChanges.length > 0 ? (
          <span className="text-ink-3">
            · {diff.headerChanges.length} header update
            {diff.headerChanges.length === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>

      {expanded ? (
        <>
      {/* ── Header field changes ─────────────────────────────────────── */}
      {diff.headerChanges.length > 0 ? (
        <div className="space-y-1.5">
          <div className="smallcaps text-ink-3">Header updates</div>
          <ul className="space-y-1.5">
            {diff.headerChanges.map((c) => (
              <li
                key={c.field}
                className="grid gap-x-2 gap-y-0.5 sm:grid-cols-[110px_1fr]"
              >
                <div className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
                  {HEADER_FIELD_LABEL[c.field]}
                </div>
                <div className="font-serif text-[13px] leading-snug text-ink">
                  <span
                    title={c.before}
                    className="line-clamp-2 italic text-ink-3 line-through"
                  >
                    {formatHeaderValue(c.before)}
                  </span>
                  <span
                    title={c.after}
                    className="mt-0.5 line-clamp-2 text-ink"
                  >
                    {formatHeaderValue(c.after)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* ── Added tasks ──────────────────────────────────────────────── */}
      {diff.added.length > 0 ? (
        <div className="space-y-1.5">
          <div className="smallcaps text-ink-3">
            Added <span className="text-ink">+{diff.added.length}</span>
          </div>
          <ul className="space-y-1.5">
            {diff.added.map((t) => (
              <li
                key={`added-${t.title}`}
                className="rounded-sm border border-accent/30 bg-accent/10 px-2 py-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <CategoryGlyph category={t.category} size={14} />
                  <span className="smallcaps-ink text-[#244c2a]">
                    {categoryMeta(t.category).label}
                  </span>
                  <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-[#244c2a]">
                    + Added
                  </span>
                </div>
                <div className="mt-0.5 font-serif text-[13.5px] leading-snug text-ink">
                  {t.title}
                </div>
                {t.detail ? (
                  <div className="mt-0.5 font-serif italic text-[12.5px] leading-snug text-ink-2">
                    {t.detail}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* ── Removed tasks ────────────────────────────────────────────── */}
      {diff.removed.length > 0 ? (
        <div className="space-y-1.5">
          <div className="smallcaps text-ink-3">
            Removed <span className="text-ink">−{diff.removed.length}</span>
          </div>
          <ul className="space-y-1.5">
            {diff.removed.map((t) => (
              <li
                key={`removed-${t.title}`}
                className="rounded-sm border border-[#c08b78]/45 bg-[#f7e6dc]/60 px-2 py-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <CategoryGlyph category={t.category} size={14} />
                  <span className="smallcaps-ink text-[#7a3220]">
                    {categoryMeta(t.category).label}
                  </span>
                  <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-[#7a3220]">
                    − Removed
                  </span>
                </div>
                <div className="mt-0.5 font-serif text-[13.5px] leading-snug text-ink-3 line-through">
                  {t.title}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* ── Modified tasks (title matched, other fields differ) ──────── */}
      {diff.modified.length > 0 ? (
        <div className="space-y-1.5">
          <div className="smallcaps text-ink-3">
            Modified <span className="text-ink">~{diff.modified.length}</span>
          </div>
          <ul className="space-y-1.5">
            {diff.modified.map((t) => (
              <li
                key={`modified-${t.title}`}
                className="rounded-sm border border-rule bg-paper px-2 py-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <CategoryGlyph category={t.category} size={14} />
                  <span className="smallcaps-ink">
                    {categoryMeta(t.category).label}
                  </span>
                  <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-ink-3">
                    ~ Modified
                  </span>
                </div>
                <div className="mt-0.5 font-serif text-[13.5px] leading-snug text-ink">
                  {t.title}
                </div>
                <ul className="mt-1 space-y-1 border-l-2 border-rule pl-2">
                  {t.changes.map((c) => (
                    <li key={c.field} className="space-y-0.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
                        {TASK_FIELD_LABEL[c.field]}
                      </div>
                      <div
                        title={c.before}
                        className="line-clamp-2 font-serif italic text-[12.5px] leading-snug text-ink-3 line-through"
                      >
                        {formatTaskFieldValue(c.field, c.before)}
                      </div>
                      <div
                        title={c.after}
                        className="line-clamp-2 font-serif text-[12.5px] leading-snug text-ink"
                      >
                        {formatTaskFieldValue(c.field, c.after)}
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
        </>
      ) : null}
    </section>
  );
}

function RevertPicker({
  history,
  currentSourceId,
  onPick,
}: {
  history: Homework[];
  currentSourceId: string | null;
  onPick: (id: string) => void;
}) {
  if (history.length === 0) {
    return (
      <Instruction className="mt-4">
        — no previous homework to revert to yet.
      </Instruction>
    );
  }
  return (
    <div className="mt-5">
      <div className="smallcaps">Reuse which prior homework?</div>
      <ol className="mt-2">
        {history.map((h) => {
          const im = iterationMeta(h.iterationType);
          const active = currentSourceId === h.id;
          return (
            <li key={h.id}>
              <button
                type="button"
                onClick={() => onPick(h.id)}
                className={clsx(
                  "flex w-full items-baseline gap-3 border-b border-rule py-2 text-left transition",
                  active ? "text-ink" : "text-ink-2 hover:text-ink",
                )}
              >
                <span className="font-mono text-[11px] tabular-nums w-7 shrink-0">
                  v{h.version}
                </span>
                <span className="min-w-0 flex-1 truncate font-serif text-[13.5px]">
                  {h.title}
                </span>
                <span className="font-serif italic text-[11.5px] text-ink-3">
                  {im.short}
                </span>
                {active ? (
                  <Icon name="check" size={13} className="text-ink" />
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function buildDraftTasksFromSuggestion(
  current: Homework,
  changes: IterationTaskChange[],
): DraftTask[] {
  const byId = new Map<string, HomeworkTask>(
    current.tasks.map((t) => [t.id, t]),
  );
  const verbByTaskId = new Map<string, IterationTaskChange>();
  for (const c of changes) {
    if (c.verb === "add") continue;
    if (c.taskId) verbByTaskId.set(c.taskId, c);
  }
  const out: DraftTask[] = [];
  for (const t of current.tasks) {
    const change = verbByTaskId.get(t.id);
    const verb = change?.verb ?? "keep";
    if (verb === "drop") continue;
    const detail = mergeDetail(
      t.detail,
      verb === "adjust" ? change?.note : undefined,
    );
    const entry: DraftTask = {
      id: nextId(),
      title: t.title,
      category: t.category,
    };
    if (detail) entry.detail = detail;
    out.push(entry);
  }
  for (const c of changes) {
    if (c.verb !== "add") continue;
    if (!c.title || !c.category) continue;
    const entry: DraftTask = {
      id: nextId(),
      title: c.title,
      category: c.category,
    };
    if (c.note) entry.detail = `Added: ${c.note}`;
    out.push(entry);
  }
  void byId;
  return out;
}

function mergeDetail(
  baseDetail: string | undefined,
  adjustNote: string | undefined,
): string | undefined {
  const base = (baseDetail ?? "").trim();
  const adjust = (adjustNote ?? "").trim();
  if (!base && !adjust) return undefined;
  if (!adjust) return base;
  if (!base) return `Adjust: ${adjust}`;
  return `Adjust: ${adjust} — ${base}`;
}

interface SuggestionApplySnapshot {
  composer: ComposerValue;
  iterationNote: string;
  mode: IterateMode;
  revertSourceId: string | null;
}

function cloneComposerValue(value: ComposerValue): ComposerValue {
  return JSON.parse(JSON.stringify(value)) as ComposerValue;
}

function IterationSuggestionCard({ homework }: { homework: Homework }) {
  const { applySuggestion, composer, setComposer, iterationNote, setIterationNote } =
    useIterateController();
  const setIterateMode = useDashboardStore((s) => s.setIterateMode);
  const setIterateRevertSourceId = useDashboardStore(
    (s) => s.setIterateRevertSourceId,
  );
  const mode = useDashboardStore((s) => s.iterateMode) ?? "refine";
  const revertSourceId = useDashboardStore((s) => s.iterateRevertSourceId);
  const slot = useDashboardStore((s) => s.iterationSuggestions[homework.id]);
  const requestSuggestion = useDashboardStore(
    (s) => s.requestIterationSuggestion,
  );
  const [applied, setApplied] = useState(false);
  const snapshotRef = useRef<SuggestionApplySnapshot | null>(null);

  useEffect(() => {
    if (!slot) {
      void requestSuggestion(homework.id);
      return;
    }
    if (slot.suggestion) return;
    if (slot.loading) return;
    if (slot.error) return;
    void requestSuggestion(homework.id);
  }, [slot, homework.id, requestSuggestion]);

  const suggestion = slot?.suggestion;
  const loading = slot?.loading;
  const error = slot?.error;

  useEffect(() => {
    setApplied(false);
    snapshotRef.current = null;
  }, [suggestion]);

  const handleApply = () => {
    if (!suggestion) return;
    snapshotRef.current = {
      composer: cloneComposerValue(composer),
      iterationNote,
      mode,
      revertSourceId,
    };
    applySuggestion(suggestion);
    setApplied(true);
    logUserAction(
      "iterate.suggestion.apply",
      {
        homeworkId: homework.id,
        recommendedMode: suggestion.recommendedMode,
        taskChangeCount: suggestion.taskChanges.length,
      },
      buildActionContext(useDashboardStore.getState()),
    );
  };

  const handleUndo = () => {
    const snap = snapshotRef.current;
    if (!snap) return;
    setComposer(snap.composer);
    setIterationNote(snap.iterationNote);
    setIterateMode(snap.mode);
    setIterateRevertSourceId(snap.revertSourceId);
    setApplied(false);
    snapshotRef.current = null;
    logUserAction(
      "iterate.suggestion.undo",
      { homeworkId: homework.id },
      buildActionContext(useDashboardStore.getState()),
    );
  };

  const suggestionDrag = useDragSource(
    suggestion
      ? {
          kind: "iteration_note",
          id: `suggestion-${homework.id}`,
          label: "AI iteration suggestion",
          excerpt: [suggestion.rationale, ...suggestion.taskChanges.map((c) => c.note ?? c.title ?? c.verb)]
            .filter(Boolean)
            .join(" · "),
        }
      : null,
  );

  return (
    <section
      {...suggestionDrag}
      data-tour="ai-iteration-suggestion"
      className={clsx(
        "rounded-md border border-rule-strong bg-paper-2/40 p-3",
        suggestionDrag.draggable && "cursor-grab active:cursor-grabbing",
      )}
    >
      <header className="flex items-baseline justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 smallcaps-ink text-[#8a3b2b]">
          <Icon name="ai" size={13} />
          AI suggested modifications
        </span>
        <button
          type="button"
          data-track-action="iterate.suggestion.regenerate"
          onClick={() => void requestSuggestion(homework.id, { force: true })}
          disabled={!!loading}
          className="btn-ghost text-[10.5px]"
          title="Re-run the suggestion"
        >
          <Icon name="refresh" size={11} className="mr-1" />
          {loading ? "Thinking…" : "Regenerate"}
        </button>
      </header>
      {loading && !suggestion ? (
        <Instruction className="mt-2">
          Reading the captured outcomes, verdicts, and patient log…
        </Instruction>
      ) : error ? (
        <Instruction className="mt-2 text-[#7a3220]">
          Couldn't reach the copilot: {error}.
        </Instruction>
      ) : !suggestion ? (
        <Instruction className="mt-2">
          No suggestion yet. The copilot will read the evaluation and propose a
          draft.
        </Instruction>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span className="rounded-full bg-accent/15 px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-widest text-accent">
              {suggestion.recommendedMode}
            </span>
            <span className="font-serif italic text-[12.5px] text-ink-2">
              {suggestion.rationale}
            </span>
          </div>
          {suggestion.taskChanges.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {suggestion.taskChanges.slice(0, 8).map((c, i) => {
                const t = c.taskId
                  ? homework.tasks.find((tk) => tk.id === c.taskId)
                  : undefined;
                return (
                  <li
                    key={`${c.verb}-${c.taskId ?? c.title ?? i}`}
                    className="flex items-baseline gap-2 font-serif text-[12.5px] text-ink"
                  >
                    <ChangeVerbBadge verb={c.verb} />
                    <span className="min-w-0 flex-1 truncate">
                      {c.verb === "add"
                        ? `${c.title ?? "(untitled)"}${
                            c.category
                              ? ` · ${categoryMeta(c.category).label}`
                              : ""
                          }`
                        : (t?.title ?? c.taskId ?? "(unknown task)")}
                    </span>
                    {c.note ? (
                      <span className="shrink-0 font-serif italic text-[11.5px] text-ink-3">
                        {c.note}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
            {applied ? (
              <button
                type="button"
                data-track-action="iterate.suggestion.undo"
                onClick={handleUndo}
                className="btn-ghost inline-flex items-center gap-1 text-[11px]"
              >
                <Icon name="refresh" size={11} />
                Undo
              </button>
            ) : null}
            <button
              type="button"
              data-track-action="iterate.suggestion.apply"
              onClick={handleApply}
              disabled={applied}
              className={clsx("btn-accent text-[11px]", applied && "opacity-60")}
              title="Apply this suggestion to the composer below"
            >
              Apply
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function ChangeVerbBadge({ verb }: { verb: IterationTaskChange["verb"] }) {
  const cls =
    verb === "keep"
      ? "bg-paper-2 text-ink-3"
      : verb === "drop"
      ? "bg-[#f7e6dc] text-[#7a3220]"
      : verb === "adjust"
      ? "bg-paper-2 text-ink-2"
      : "bg-accent/15 text-accent";
  return (
    <span
      className={clsx(
        "shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest",
        cls,
      )}
    >
      {verb}
    </span>
  );
}

function diffHomework(prev: Homework, next: ComposerValue): HomeworkDiff {
  const norm = (s: string) => s.trim().toLowerCase();

  // ── Header field comparison ─────────────────────────────────────────────
  const headerChanges: HeaderChange[] = [];
  const headerPairs: { field: HeaderField; before: string; after: string }[] = [
    { field: "title", before: prev.title, after: next.title },
    { field: "summary", before: prev.summary, after: next.summary },
    {
      field: "clinicianNote",
      before: prev.clinicianNote ?? "",
      after: next.clinicianNote ?? "",
    },
    { field: "dueAt", before: prev.dueAt, after: next.dueAt },
  ];
  for (const pair of headerPairs) {
    if ((pair.before ?? "").trim() !== (pair.after ?? "").trim()) {
      headerChanges.push(pair);
    }
  }

  // ── Task-by-task comparison (matched on normalized title) ───────────────
  const prevByTitle = new Map<string, HomeworkTask>();
  for (const t of prev.tasks) prevByTitle.set(norm(t.title), t);

  const nextByTitle = new Map<string, DraftTask>();
  for (const t of next.tasks) {
    if (!t.title.trim()) continue;
    nextByTitle.set(norm(t.title), t);
  }

  const added: DiffTaskAdded[] = [];
  const modified: DiffTaskModified[] = [];
  let unchanged = 0;

  for (const t of next.tasks) {
    if (!t.title.trim()) continue;
    const match = prevByTitle.get(norm(t.title));
    if (!match) {
      added.push({
        title: t.title.trim(),
        category: t.category,
        detail: t.detail?.trim() || undefined,
        explanation: t.explanation?.trim() || undefined,
      });
      continue;
    }
    const changes: DiffTaskModified["changes"] = [];
    if (match.category !== t.category) {
      changes.push({
        field: "category",
        before: match.category,
        after: t.category,
      });
    }
    if ((match.detail ?? "").trim() !== (t.detail ?? "").trim()) {
      changes.push({
        field: "detail",
        before: match.detail ?? "",
        after: t.detail ?? "",
      });
    }
    if ((match.learningMaterial ?? "").trim() !== (t.learningMaterial ?? "").trim()) {
      changes.push({
        field: "learningMaterial",
        before: match.learningMaterial ?? "",
        after: t.learningMaterial ?? "",
      });
    }
    if ((match.frequency ?? "").trim() !== (t.frequency ?? "").trim()) {
      changes.push({
        field: "frequency",
        before: match.frequency ?? "",
        after: t.frequency ?? "",
      });
    }
    if ((match.explanation ?? "").trim() !== (t.explanation ?? "").trim()) {
      changes.push({
        field: "explanation",
        before: match.explanation ?? "",
        after: t.explanation ?? "",
      });
    }
    if (changes.length > 0) {
      modified.push({ title: t.title.trim(), category: t.category, changes });
    } else {
      unchanged += 1;
    }
  }

  const removed: DiffTaskRemoved[] = [];
  for (const t of prev.tasks) {
    if (!nextByTitle.has(norm(t.title))) {
      removed.push({ title: t.title, category: t.category });
    }
  }

  return { headerChanges, added, removed, modified, unchanged };
}
