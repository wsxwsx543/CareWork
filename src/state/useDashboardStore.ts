import { create } from "zustand";
import type {
  ChatMessage,
  ContextChip,
  CreateDraftSeed,
  Homework,
  HomeworkTask,
  IterateDraftSeed,
  MainTab,
  Patient,
  Phase,
  Proposal,
  RefTarget,
  TaskCategory,
  TaskLoggingFormat,
  TaskStatus,
  UiDensity,
} from "@/types";
import type { IterateEditTarget } from "@/lib/draftSession";
import { loadUiDensity, saveUiDensity } from "@/lib/uiDensity";
import { patients as seedPatients, defaultPatientId } from "@/fixtures/patients";
import { seedHomework } from "@/fixtures/homework";
import { orderedTasks, taskRefId } from "@/lib/refs";
import {
  ensureDetailHasLoggingFrequency,
  inferExpectedLogFormat,
} from "@/lib/taskLogging";
import type { ComposerValue } from "@/components/homework/HomeworkComposer";
import type { AiAction, ApplyAiActionsResult } from "@/lib/aiActions";
import {
  applyActionsToComposer,
  composerToCreateDraftSeed,
  normalizeActionsForHomework,
  resolveTaskId,
} from "@/lib/aiActions";
import { aiContextKey, type CwDropPayload } from "@/lib/dragToAi";
import {
  requestEvaluationBrief as runBriefCall,
  requestOutcomeAudit as runAuditCall,
  requestVisitHandoff as runHandoffCall,
  type EvaluationBrief,
  type OutcomeAudit,
  type VisitHandoff,
} from "@/lib/evaluationBrief";
import {
  requestIterationSuggestion as runSuggestionCall,
  type IterationSuggestion,
} from "@/lib/iterationSuggestion";
import {
  requestSyntheticReviewData as runSyntheticReviewCall,
  type SyntheticTaskReview,
} from "@/lib/syntheticReview";
import {
  buildActionContext,
  logUserAction,
} from "@/lib/userActionLog";

export interface HomeworkSnapshot {
  homeworkId: string;
  homework: Homework;
}

export interface DraftActionRequest {
  nonce: number;
  actions: AiAction[];
  messageId?: string;
}

export interface DraftRestoreRequest {
  nonce: number;
  snapshot: ComposerValue;
  messageId?: string;
}

export interface DraftApplyRecord {
  target: "create" | "iterate";
  applied: number;
  skipped: number;
  /** Composer state before this apply — used for Undo. */
  snapshot: ComposerValue;
  undone: boolean;
}

export interface HomeworkApplyRecord {
  homeworkId: string;
  applied: number;
  skipped: number;
  /** Homework state before this apply — used for Undo. */
  snapshot: HomeworkSnapshot;
  undone: boolean;
}

function cloneHomework(hw: Homework): Homework {
  return JSON.parse(JSON.stringify(hw)) as Homework;
}

function summarizeAiActionOps(actions: AiAction[]): string[] {
  return actions.map((a) => a.op);
}

interface CreateDraftInput {
  patientId: string;
  title: string;
  summary: string;
  dueAt: string;
  clinicianNote?: string;
  tasks: Pick<
    HomeworkTask,
    | "title"
    | "category"
    | "frequency"
    | "learningMaterial"
    | "detail"
    | "explanation"
    | "expectedLogFormat"
  >[];
}

export type ComposerIntentKind = "packet" | "section" | "task" | "newTask";

export interface PatientDraft extends Partial<Omit<Patient, "id" | "name">> {
  name: string;
}

export interface ComposerIntent {
  kind: ComposerIntentKind;
  targetId?: string;
  category?: TaskCategory;
  nonce: number;
}

/** Active full-screen popup in card mode (and phase modals).
 *  - "create" / "evaluate" / "iterate" — phase workflow modals
 *  - "packetEdit" — homework header edit modal
 *  - "taskDetail" — read-deeper popup for a single task
 *  - "taskEdit" — title/category/detail editor for a single task
 *  - "newTask" — add a new task to a category
 */
export type ActiveModal =
  | { kind: "create" }
  | { kind: "evaluate" }
  | { kind: "iterate" }
  | { kind: "packetEdit" }
  | { kind: "taskDetail"; taskId: string }
  | { kind: "taskEdit"; taskId: string }
  | { kind: "newTask"; category: TaskCategory }
  | { kind: "homeworkPreview"; homeworkId: string }
  | null;

export interface EvaluationBriefSlot {
  brief?: EvaluationBrief;
  loading: boolean;
  error?: string;
  raw?: string;
}

export interface OutcomeAuditSlot {
  audit?: OutcomeAudit;
  loading: boolean;
  error?: string;
}

export interface VisitHandoffSlot {
  handoff?: VisitHandoff;
  loading: boolean;
  error?: string;
}

export interface IterationSuggestionSlot {
  suggestion?: IterationSuggestion;
  loading: boolean;
  error?: string;
  raw?: string;
}

export interface SyntheticReviewSlot {
  loading: boolean;
  mode?: "current" | "iterations";
  iterationStep?: number;
  iterationTotal?: number;
  error?: string;
  raw?: string;
  generatedAt?: string;
  /** Deferred synthetic patches — merged into homework on Review entry. */
  pendingTaskPatches?: SyntheticTaskReview[];
  /** True once pending patches have been merged into homework. */
  revealed?: boolean;
}

export type IterateMode = "refine" | "pivot" | "revert";

/** Bottom-dock assign action while in iterate phase (published by iterate UI). */
export interface IterateFlowState {
  canSubmit: boolean;
  submitLabel: string;
  submitHint: string;
  onSubmit: () => void;
}

/** Bottom-dock assign action while in create phase (published by CreatePanel). */
export interface CreateFlowState {
  canSubmit: boolean;
  submitLabel: string;
  submitHint: string;
  onSubmit: () => void;
}

interface DashboardState {
  patients: Patient[];
  homeworkById: Record<string, Homework>;
  selectedPatientId: string;
  selectedHomeworkId: string | null;
  phase: Phase | null;
  mainTab: MainTab;
  aiDrawerOpen: boolean;
  chatThreads: Record<string, ChatMessage[]>;
  chips: ContextChip[];
  sectionOpen: Record<string, boolean>;
  taskOpen: Record<string, boolean>;
  highlightedRef: RefTarget | null;
  activeSectionCategory: TaskCategory | null;
  pageBriefs: Record<string, string>;
  createDraftSeed: CreateDraftSeed | null;
  iterateDraftSeed: IterateDraftSeed | null;
  /** Live composer draft mirrored from Create/Iterate panels for AI context. */
  draftComposerSnapshot: ComposerValue | null;
  /** True after opening a proposal in the composer; cleared when homework is assigned. */
  composerDraftActive: boolean;
  createDraftActionRequest: DraftActionRequest | null;
  createDraftRestoreRequest: DraftRestoreRequest | null;
  iterateDraftActionRequest: DraftActionRequest | null;
  iterateDraftRestoreRequest: DraftRestoreRequest | null;
  /** Per chat-message draft apply records (auto-apply while drafting). */
  draftApplyByMessageId: Record<string, DraftApplyRecord>;
  /** Per chat-message live-homework apply records (ActionsCard). */
  homeworkApplyByMessageId: Record<string, HomeworkApplyRecord>;
  composerOpen: boolean;
  composerIntent: ComposerIntent | null;
  evaluateFocusCategory: TaskCategory | null;
  /** Card-mode task review wizard cursor — id of the task currently being
   *  evaluated in the `evaluate` modal. Resets when leaving evaluate. */
  evaluateReviewTaskId: string | null;
  /** Card-mode inline task detail — id of the expanded task in the grid. */
  cardExpandedTaskId: string | null;
  /** Components attached to the copilot input (Cursor-style context). */
  aiContextItems: CwDropPayload[];
  historyOpen: boolean;
  /** True while the onboarding tutorial overlay is showing. */
  tutorialOpen: boolean;
  /** Standard = full layout; concise = layered / collapsible presentation;
   *  card = flat task-card grid with modal-based editing. */
  uiDensity: UiDensity;
  /** Currently displayed full-screen modal popup (mostly used in card mode). */
  activeModal: ActiveModal;

  /** AI-generated evaluation artifacts, keyed by homework id. */
  evaluationBriefs: Record<string, EvaluationBriefSlot>;
  /** Clinician-accepted section verdicts per homework / category. */
  acceptedSectionVerdicts: Record<string, Partial<Record<TaskCategory, string>>>;
  /** Task ids the clinician dismissed the AI outcome draft for (so the empty input shows instead). */
  dismissedTaskDrafts: Record<string, Record<string, true>>;
  /** AI outcome-audit results per homework. */
  evaluationAudits: Record<string, OutcomeAuditSlot>;
  /** Audit flags the clinician dismissed (task ids). */
  dismissedAuditFlags: Record<string, Record<string, true>>;
  /** AI visit-handoff results per homework. */
  evaluationHandoffs: Record<string, VisitHandoffSlot>;
  /** AI iteration suggestions per homework. */
  iterationSuggestions: Record<string, IterationSuggestionSlot>;
  /** AI-generated synthetic review data status per homework. */
  syntheticReviewByHomework: Record<string, SyntheticReviewSlot>;
  /** Assign-to-patient action for PhaseFlowDock during iterate. */
  iterateFlow: IterateFlowState | null;
  /** Assign-to-patient action for PhaseFlowDock during create. */
  createFlow: CreateFlowState | null;
  /** Iteration mode while phase is iterate (synced from IterateController). */
  iterateMode: IterateMode | null;
  /** Prior packet selected for reuse preview (iterate + revert only). */
  iterateRevertSourceId: string | null;
  /** Which iterate surface chat actions should target (reference vs next draft). */
  iterateEditTarget: IterateEditTarget | null;
  /** Homework id shown on the iterate reference slide (last / current packet). */
  iterateReferenceHomeworkId: string | null;
  /** User-created patient id → iteration-history demo twin patient id. */
  patientIterationDemoById: Record<string, string>;

  addPatient: (draft: PatientDraft) => string;
  selectPatient: (id: string) => void;
  selectHomework: (id: string | null) => void;
  setPhase: (phase: Phase | null) => void;
  setMainTab: (tab: MainTab) => void;
  toggleAiDrawer: (open?: boolean) => void;
  toggleChip: (id: ContextChip["id"]) => void;

  toggleTask: (homeworkId: string, taskId: string, status: TaskStatus) => void;
  setTaskOutcome: (homeworkId: string, taskId: string, outcome: string) => void;
  synthesizeCurrentHomeworkData: (homeworkId: string) => Promise<void>;
  revealSyntheticReviewData: (homeworkId: string) => void;
  synthesizeIterationHistoryData: (
    homeworkId: string,
    opts?: { preserveSelection?: boolean },
  ) => Promise<void>;
  setSectionNote: (homeworkId: string, category: TaskCategory, note: string) => void;

  createAndAssignHomework: (input: CreateDraftInput) => string;
  refineHomework: (
    prevId: string,
    edits: {
      title: string;
      summary: string;
      dueAt: string;
      iterationNote?: string;
      tasks: Pick<
        HomeworkTask,
        | "title"
        | "category"
        | "frequency"
        | "learningMaterial"
        | "detail"
        | "expectedLogFormat"
      >[];
    },
  ) => string;
  pivotHomework: (prevId: string, draft: CreateDraftInput & { iterationNote?: string }) => string;
  revertToHomework: (prevId: string, sourceId: string, iterationNote?: string) => string;

  threadKey: () => string;
  appendChatMessage: (msg: ChatMessage) => void;
  updateChatMessage: (id: string, patch: Partial<ChatMessage>) => void;

  setSectionOpen: (key: string, open: boolean) => void;
  setTaskOpen: (id: string, open: boolean) => void;
  setHighlightedRef: (ref: RefTarget | null) => void;
  setActiveSectionCategory: (cat: TaskCategory | null) => void;
  openSectionAndScroll: (hwId: string, category: TaskCategory, taskRef?: string) => void;
  setPageBrief: (key: string, brief: string) => void;
  applyProposalToDraft: (proposal: Proposal) => void;
  clearDraftSeeds: () => void;

  setComposerOpen: (open: boolean) => void;
  openComposer: (
    intent: Omit<ComposerIntent, "nonce"> & { nonce?: number },
  ) => void;
  closeComposer: () => void;
  setEvaluateFocusCategory: (cat: TaskCategory | null) => void;
  setEvaluateReviewTaskId: (taskId: string | null) => void;
  setCardExpandedTaskId: (taskId: string | null) => void;
  /** Initialize the review cursor to the first task missing an outcome
   *  (or the first task if all have one). No-op if homework is empty. */
  initEvaluateReviewTask: (homeworkId: string) => void;
  /** Move the review cursor by `delta` positions within the ordered task
   *  list. Clamps at the ends; no wrap-around. */
  goToEvaluateReviewTask: (delta: -1 | 1) => void;
  addTaskInPlace: (
    homeworkId: string,
    partial: {
      title?: string;
      category: TaskCategory;
      frequency?: string;
      learningMaterial?: string;
      detail?: string;
      explanation?: string;
      expectedLogFormat?: TaskLoggingFormat;
    },
  ) => string;
  updateTaskInPlace: (
    homeworkId: string,
    taskId: string,
    patch: Partial<
      Pick<
        HomeworkTask,
        | "title"
        | "category"
        | "frequency"
        | "learningMaterial"
        | "detail"
        | "explanation"
        | "status"
        | "outcome"
        | "expectedLogFormat"
      >
    >,
  ) => void;
  removeTaskInPlace: (homeworkId: string, taskId: string) => void;
  updatePacketHeader: (
    homeworkId: string,
    patch: Partial<
      Pick<Homework, "title" | "summary" | "clinicianNote" | "dueAt">
    >,
  ) => void;
  applyAiActions: (
    homeworkId: string,
    actions: AiAction[],
    messageId?: string,
  ) => ApplyAiActionsResult | null;
  restoreHomeworkSnapshot: (
    snapshot: HomeworkSnapshot,
    messageId?: string,
  ) => void;
  setDraftComposerSnapshot: (composer: ComposerValue | null) => void;
  endComposerDraftSession: () => void;
  requestCreateDraftActions: (actions: AiAction[], messageId?: string) => void;
  requestIterateDraftActions: (actions: AiAction[], messageId?: string) => void;
  restoreCreateDraftComposer: (
    snapshot: ComposerValue,
    messageId?: string,
  ) => void;
  restoreIterateDraftComposer: (
    snapshot: ComposerValue,
    messageId?: string,
  ) => void;
  clearDraftApply: (messageId: string) => void;
  applyAiActionsToCreateDraft: (
    actions: AiAction[],
  ) => { applied: number; skipped: number } | null;
  restoreCreateDraftSeed: (seed: CreateDraftSeed) => void;

  addAiContext: (payload: CwDropPayload) => void;
  removeAiContext: (key: string) => void;
  clearAiContext: () => void;
  setHistoryOpen: (open: boolean) => void;
  setTutorialOpen: (open: boolean) => void;
  setUiDensity: (density: UiDensity) => void;
  toggleUiDensity: () => void;
  openModal: (modal: ActiveModal) => void;
  closeModal: () => void;

  requestEvaluationBrief: (homeworkId: string, opts?: { force?: boolean }) => Promise<void>;
  acceptSectionVerdict: (
    homeworkId: string,
    category: TaskCategory,
    text: string,
  ) => void;
  clearAcceptedSectionVerdict: (homeworkId: string, category: TaskCategory) => void;
  dismissTaskDraft: (homeworkId: string, taskId: string) => void;
  restoreTaskDraft: (homeworkId: string, taskId: string) => void;
  requestOutcomeAudit: (homeworkId: string) => Promise<void>;
  dismissAuditFlag: (homeworkId: string, taskId: string) => void;
  requestVisitHandoff: (homeworkId: string) => Promise<void>;
  seedIterateFromHandoff: (homeworkId: string) => boolean;
  /** Persist the latest evaluation brief headline + discussion topics onto the
   *  homework's `evaluationSummary` and stamp `reviewedAt`. */
  setEvaluationSummary: (homeworkId: string) => void;
  /** Finish the Evaluate sub-stage: persist verdicts + summary onto the
   *  homework and switch to phase=iterate. */
  finishEvaluateMoveToIterate: (homeworkId: string) => void;
  requestIterationSuggestion: (
    homeworkId: string,
    opts?: { force?: boolean },
  ) => Promise<void>;
  setIterateFlow: (flow: IterateFlowState | null) => void;
  setCreateFlow: (flow: CreateFlowState | null) => void;
  setIterateMode: (mode: IterateMode | null) => void;
  setIterateRevertSourceId: (id: string | null) => void;
  setIterateEditTarget: (target: IterateEditTarget | null) => void;
  setIterateReferenceHomeworkId: (homeworkId: string | null) => void;
  /** Pick a prior packet for reuse preview without leaving iterate phase. */
  selectIterateRevertSource: (homeworkId: string) => void;
}

const defaultChips: ContextChip[] = [
  { id: "patient", label: "Patient summary", enabled: true },
  { id: "homework", label: "Current homework", enabled: true },
  { id: "ehr", label: "EHR excerpt", enabled: true },
  { id: "labs", label: "Recent labs", enabled: true },
  { id: "meds", label: "Medications", enabled: true },
];

function indexHomework(list: Homework[]): Record<string, Homework> {
  return list.reduce<Record<string, Homework>>((acc, hw) => {
    acc[hw.id] = hw;
    return acc;
  }, {});
}

function nextVersion(byId: Record<string, Homework>, patientId: string): number {
  const versions = Object.values(byId)
    .filter((h) => h.patientId === patientId)
    .map((h) => h.version);
  return versions.length === 0 ? 1 : Math.max(...versions) + 1;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(startIso: string, days: number): string {
  const d = new Date(`${startIso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function newId(prefix = "hw"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Archive the patient's currently active homework (if any) as completed,
 * and stamp a reviewed-at date. Returns the patched map.
 */
function archiveActive(
  byId: Record<string, Homework>,
  patientId: string,
): Record<string, Homework> {
  const next = { ...byId };
  for (const hw of Object.values(byId)) {
    if (hw.patientId === patientId && hw.status === "active") {
      next[hw.id] = { ...hw, status: "completed", reviewedAt: today() };
    }
  }
  return next;
}

function cloneTasks(tasks: HomeworkTask[]): HomeworkTask[] {
  return tasks.map((t) => ({
    id: newId("t"),
    title: t.title,
    category: t.category,
    frequency: t.frequency,
    learningMaterial: t.learningMaterial,
    detail: t.detail,
    expectedLogFormat: t.expectedLogFormat,
    status: "pending",
  }));
}

function buildTasks(
  inputs: Pick<
    HomeworkTask,
    | "title"
    | "category"
    | "frequency"
    | "learningMaterial"
    | "detail"
    | "explanation"
    | "expectedLogFormat"
  >[],
): HomeworkTask[] {
  return inputs.map((t) => ({
    id: newId("t"),
    title: t.title,
    category: t.category,
    frequency: t.frequency,
    learningMaterial: t.learningMaterial,
    detail: ensureDetailHasLoggingFrequency(t),
    explanation: t.explanation,
    expectedLogFormat: inferExpectedLogFormat(t),
    status: "pending",
  }));
}

function cloneHomeworkForPatient(source: Homework, targetPatientId: string): Homework {
  const id = newId();
  return {
    id,
    patientId: targetPatientId,
    title: source.title,
    summary: source.summary,
    status: "active",
    version: 1,
    iterationType: "initial",
    clinicianNote: source.clinicianNote,
    sectionNotes: source.sectionNotes ? { ...source.sectionNotes } : undefined,
    createdAt: today(),
    dueAt: source.dueAt,
    tasks: buildTasks(
      source.tasks.map((t) => ({
        title: t.title,
        category: t.category,
        frequency: t.frequency,
        learningMaterial: t.learningMaterial,
        detail: t.detail,
        explanation: t.explanation,
        expectedLogFormat: t.expectedLogFormat,
      })),
    ),
    comments: [],
    links: [],
  };
}

function demoPatientHasHomework(
  homeworkById: Record<string, Homework>,
  demoPatientId: string,
): boolean {
  return Object.values(homeworkById).some((hw) => hw.patientId === demoPatientId);
}

function applySyntheticTaskPatches(
  hw: Homework,
  patches: SyntheticTaskReview[],
): HomeworkTask[] {
  const patchByTaskId = new Map(patches.map((t) => [t.taskId, t]));
  return hw.tasks.map((task) => {
    const patch = patchByTaskId.get(task.id);
    if (!patch) return task;
    return {
      ...task,
      status: patch.status,
      patientResponse: patch.patientResponse ?? task.patientResponse,
      log: patch.log ?? task.log,
    };
  });
}

export const useDashboardStore = create<DashboardState>((set, get) => {
  const logAction = (
    type: string,
    detail: Record<string, unknown> = {},
  ) => {
    logUserAction(type, detail, buildActionContext(get()));
  };

  const schedulePostAssignSynthesis = (opts: {
    homeworkId: string;
    patientId: string;
    isFirstInitialAssign: boolean;
  }) => {
    void get().synthesizeCurrentHomeworkData(opts.homeworkId);

    if (!opts.isFirstInitialAssign) return;

    const state = get();
    const demoPatientId = state.patientIterationDemoById[opts.patientId];
    if (!demoPatientId || demoPatientHasHomework(state.homeworkById, demoPatientId)) {
      return;
    }

    const sourceHw = state.homeworkById[opts.homeworkId];
    if (!sourceHw) return;

    const demoHomework = cloneHomeworkForPatient(sourceHw, demoPatientId);
    set((s) => ({
      homeworkById: { ...s.homeworkById, [demoHomework.id]: demoHomework },
    }));
    void get().synthesizeIterationHistoryData(demoHomework.id, {
      preserveSelection: true,
    });
  };

  return {
  patients: seedPatients,
  homeworkById: indexHomework(seedHomework),
  selectedPatientId: defaultPatientId,
  selectedHomeworkId: null,
  phase: null,
  mainTab: "current",
  aiDrawerOpen: true,
  chatThreads: {},
  chips: defaultChips,
  sectionOpen: {},
  taskOpen: {},
  highlightedRef: null,
  activeSectionCategory: null,
  pageBriefs: {},
  createDraftSeed: null,
  iterateDraftSeed: null,
  draftComposerSnapshot: null,
  composerDraftActive: false,
  createDraftActionRequest: null,
  createDraftRestoreRequest: null,
  iterateDraftActionRequest: null,
  iterateDraftRestoreRequest: null,
  draftApplyByMessageId: {},
  homeworkApplyByMessageId: {},
  composerOpen: false,
  composerIntent: null,
  evaluateFocusCategory: null,
  evaluateReviewTaskId: null,
  cardExpandedTaskId: null,
  aiContextItems: [],
  historyOpen: false,
  tutorialOpen: false,
  uiDensity: loadUiDensity(),
  activeModal: null,
  evaluationBriefs: {},
  acceptedSectionVerdicts: {},
  dismissedTaskDrafts: {},
  evaluationAudits: {},
  dismissedAuditFlags: {},
  evaluationHandoffs: {},
  iterationSuggestions: {},
  syntheticReviewByHomework: {},
  iterateFlow: null,
  createFlow: null,
  iterateMode: null,
  iterateRevertSourceId: null,
  iterateEditTarget: null,
  iterateReferenceHomeworkId: null,
  patientIterationDemoById: {},

  addPatient: (draft) => {
    const id = `p_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const today = new Date();
    const inTwoWeeks = new Date(today.getTime() + 14 * 24 * 60 * 60 * 1000);
    const isoDay = (d: Date) => d.toISOString().slice(0, 10);
    const trimmed = draft.name.trim();
    const initials =
      draft.initials?.trim() ||
      trimmed
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join("") ||
      "?";
    const newPatient: Patient = {
      id,
      name: trimmed,
      age: draft.age ?? 0,
      pronouns: draft.pronouns ?? "—",
      primaryCondition: draft.primaryCondition ?? "—",
      conditions: draft.conditions ?? [],
      lastVisit: draft.lastVisit ?? isoDay(today),
      nextVisit: draft.nextVisit ?? isoDay(inTwoWeeks),
      avatarColor: draft.avatarColor ?? "#cfc8b8",
      initials,
      ehrSummary: draft.ehrSummary ?? "",
      recentLabs: draft.recentLabs ?? [],
      medications: draft.medications ?? [],
    };
    const demoId = `p_${Date.now().toString(36)}_demo_${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const demoPatient: Patient = {
      ...newPatient,
      id: demoId,
      name: `${trimmed} (iteration demo)`,
      initials: `${initials}D`.slice(0, 3),
      conditions: newPatient.conditions.map((c) => ({ ...c })),
      recentLabs: newPatient.recentLabs.map((l) => ({ ...l })),
      medications: newPatient.medications.map((m) => ({ ...m })),
    };
    set((state) => ({
      patients: [...state.patients, newPatient, demoPatient],
      patientIterationDemoById: {
        ...state.patientIterationDemoById,
        [id]: demoId,
      },
    }));
    logAction("patient.add", { patientId: id, name: trimmed, demoPatientId: demoId });
    return id;
  },

  selectPatient: (id) => {
    set(() => ({
      selectedPatientId: id,
      selectedHomeworkId: null,
      mainTab: "current",
    }));
    logAction("nav.patient_select", { patientId: id });
  },

  selectHomework: (id) => {
    set({ selectedHomeworkId: id, cardExpandedTaskId: null });
    logAction("nav.homework_select", { homeworkId: id });
  },
  setPhase: (phase) => {
    const prev = get().phase;
    set((state) => ({
      phase,
      evaluateReviewTaskId:
        phase === "evaluate" ? state.evaluateReviewTaskId : null,
      cardExpandedTaskId: phase !== null ? null : state.cardExpandedTaskId,
      iterateFlow: phase === "iterate" ? state.iterateFlow : null,
      createFlow: phase === "create" ? state.createFlow : null,
      iterateMode: phase === "iterate" ? state.iterateMode ?? "refine" : null,
      iterateRevertSourceId:
        phase === "iterate" ? state.iterateRevertSourceId : null,
      iterateEditTarget: phase === "iterate" ? "workspace" : null,
    }));
    logAction("nav.phase_change", { from: prev, to: phase });
    if (phase === "evaluate") {
      const hw = focusedHomeworkForState(get());
      if (hw) get().revealSyntheticReviewData(hw.id);
    }
  },
  setIterateFlow: (flow) => set({ iterateFlow: flow }),
  setCreateFlow: (flow) => set({ createFlow: flow }),
  setIterateMode: (mode) => {
    const prev = get().iterateMode;
    set({ iterateMode: mode });
    logAction("iterate.mode_change", { from: prev, to: mode });
  },
  setIterateRevertSourceId: (id) => set({ iterateRevertSourceId: id }),
  setIterateEditTarget: (target) => {
    const prev = get().iterateEditTarget;
    set({ iterateEditTarget: target });
    logAction("iterate.edit_target_change", { from: prev, to: target });
  },
  setIterateReferenceHomeworkId: (homeworkId) =>
    set({ iterateReferenceHomeworkId: homeworkId }),
  selectIterateRevertSource: (homeworkId) => {
    const state = get();
    if (state.phase === "iterate") {
      set({
        iterateMode: "revert",
        iterateRevertSourceId: homeworkId,
        historyOpen: true,
      });
      return;
    }
    set({
      selectedHomeworkId: homeworkId,
      cardExpandedTaskId: null,
      mainTab: "current",
      phase: null,
    });
  },
  setMainTab: (tab) =>
    set({ mainTab: tab, phase: null, cardExpandedTaskId: null }),

  toggleAiDrawer: (open) =>
    set((state) => ({ aiDrawerOpen: typeof open === "boolean" ? open : !state.aiDrawerOpen })),

  toggleChip: (id) =>
    set((state) => ({
      chips: state.chips.map((chip) =>
        chip.id === id ? { ...chip, enabled: !chip.enabled } : chip,
      ),
    })),

  toggleTask: (homeworkId, taskId, status) =>
    set((state) => {
      const hw = state.homeworkById[homeworkId];
      if (!hw) return state;
      return {
        homeworkById: {
          ...state.homeworkById,
          [homeworkId]: {
            ...hw,
            tasks: hw.tasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
          },
        },
      };
    }),

  setTaskOutcome: (homeworkId, taskId, outcome) => {
    const state = get();
    const hw = state.homeworkById[homeworkId];
    if (!hw) return;
    const task = hw.tasks.find((t) => t.id === taskId);
    if (!task) return;
    const prev = task.outcome ?? "";
    if (prev === outcome) return;
    set((s) => {
      const latest = s.homeworkById[homeworkId];
      if (!latest) return s;
      const audits = { ...s.evaluationAudits };
      delete audits[homeworkId];
      const handoffs = { ...s.evaluationHandoffs };
      delete handoffs[homeworkId];
      return {
        homeworkById: {
          ...s.homeworkById,
          [homeworkId]: {
            ...latest,
            tasks: latest.tasks.map((t) =>
              t.id === taskId ? { ...t, outcome } : t,
            ),
          },
        },
        evaluationAudits: audits,
        evaluationHandoffs: handoffs,
      };
    });
    logAction("eval.outcome.save", {
      homeworkId,
      taskId,
      noteLength: outcome.trim().length,
      hadPrevious: prev.trim().length > 0,
    });
  },

  synthesizeCurrentHomeworkData: async (homeworkId) => {
    const state = get();
    const hw = state.homeworkById[homeworkId];
    if (!hw || hw.tasks.length === 0) return;
    const existing = state.syntheticReviewByHomework[homeworkId];
    if (existing?.loading) return;
    const patient = state.patients.find((p) => p.id === hw.patientId);

    set((s) => ({
      syntheticReviewByHomework: {
        ...s.syntheticReviewByHomework,
        [homeworkId]: {
          loading: true,
          mode: "current",
          iterationStep: undefined,
          iterationTotal: undefined,
          error: undefined,
          pendingTaskPatches: undefined,
          revealed: false,
          raw: existing?.raw,
          generatedAt: existing?.generatedAt,
        },
      },
    }));
    logAction("synthetic.generate_start", { homeworkId, taskCount: hw.tasks.length });

    try {
      const endDate = today();
      const startDate = addDaysIso(endDate, -90);
      const result = await runSyntheticReviewCall(hw, patient, {
        startDate,
        endDate,
        timeoutMs: 60000,
      });
      if (!result.tasks) {
        const errorMsg =
          result.error ?? "Couldn't parse synthesized review JSON from DeepSeek.";
        set((s) => ({
          syntheticReviewByHomework: {
            ...s.syntheticReviewByHomework,
            [homeworkId]: {
              loading: false,
              mode: undefined,
              iterationStep: undefined,
              iterationTotal: undefined,
              error: errorMsg,
              raw: result.raw,
              generatedAt: s.syntheticReviewByHomework[homeworkId]?.generatedAt,
            },
          },
        }));
        logAction("synthetic.generate_error", { homeworkId, error: errorMsg });
        return;
      }

      set((s) => ({
        syntheticReviewByHomework: {
          ...s.syntheticReviewByHomework,
          [homeworkId]: {
            loading: false,
            mode: undefined,
            iterationStep: undefined,
            iterationTotal: undefined,
            error: undefined,
            pendingTaskPatches: result.tasks!,
            revealed: false,
            raw: result.raw,
            generatedAt: new Date().toISOString(),
          },
        },
      }));
      logAction("synthetic.generate_complete", {
        homeworkId,
        taskPatchCount: result.tasks.length,
        deferred: true,
      });

      const after = get();
      if (after.phase === "evaluate") {
        const focused = focusedHomeworkForState(after);
        if (focused?.id === homeworkId) {
          get().revealSyntheticReviewData(homeworkId);
        }
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Synthetic generation failed.";
      set((s) => ({
        syntheticReviewByHomework: {
          ...s.syntheticReviewByHomework,
          [homeworkId]: {
            loading: false,
            mode: undefined,
            iterationStep: undefined,
            iterationTotal: undefined,
            error: message,
            raw: s.syntheticReviewByHomework[homeworkId]?.raw,
            generatedAt: s.syntheticReviewByHomework[homeworkId]?.generatedAt,
          },
        },
      }));
      logAction("synthetic.generate_error", { homeworkId, error: message });
    }
  },

  revealSyntheticReviewData: (homeworkId) => {
    const before = get().syntheticReviewByHomework[homeworkId];
    if (!before?.pendingTaskPatches?.length || before.revealed) return;
    const taskPatchCount = before.pendingTaskPatches.length;
    set((s) => {
      const slot = s.syntheticReviewByHomework[homeworkId];
      if (!slot?.pendingTaskPatches?.length || slot.revealed) return s;
      const latest = s.homeworkById[homeworkId];
      if (!latest) return s;
      const patchedTasks = applySyntheticTaskPatches(
        latest,
        slot.pendingTaskPatches,
      );
      const audits = { ...s.evaluationAudits };
      delete audits[homeworkId];
      const handoffs = { ...s.evaluationHandoffs };
      delete handoffs[homeworkId];
      return {
        homeworkById: {
          ...s.homeworkById,
          [homeworkId]: { ...latest, tasks: patchedTasks },
        },
        evaluationAudits: audits,
        evaluationHandoffs: handoffs,
        syntheticReviewByHomework: {
          ...s.syntheticReviewByHomework,
          [homeworkId]: {
            ...slot,
            revealed: true,
          },
        },
      };
    });
    logAction("synthetic.reveal", { homeworkId, taskPatchCount });
  },

  synthesizeIterationHistoryData: async (homeworkId, opts) => {
    const preserveSelection = opts?.preserveSelection ?? false;
    const state = get();
    const hw = state.homeworkById[homeworkId];
    if (!hw || hw.tasks.length === 0) return;
    const existing = state.syntheticReviewByHomework[homeworkId];
    if (existing?.loading) return;
    const patient = state.patients.find((p) => p.id === hw.patientId);
    if (!patient) return;

    set((s) => ({
      syntheticReviewByHomework: {
        ...s.syntheticReviewByHomework,
        [homeworkId]: {
          loading: true,
          mode: "iterations",
          iterationStep: 0,
          iterationTotal: 3,
          error: undefined,
          raw: existing?.raw,
          generatedAt: existing?.generatedAt,
        },
      },
    }));

    try {
      const markIterationStep = (step: number) =>
        set((s) => ({
          syntheticReviewByHomework: {
            ...s.syntheticReviewByHomework,
            [homeworkId]: {
              loading: true,
              mode: "iterations",
              iterationStep: step,
              iterationTotal: 3,
              error: undefined,
              raw: s.syntheticReviewByHomework[homeworkId]?.raw,
              generatedAt: s.syntheticReviewByHomework[homeworkId]?.generatedAt,
            },
          },
        }));

      const baseStart = addDaysIso(today(), -90);
      const month1End = addDaysIso(baseStart, 30);
      const month2End = addDaysIso(month1End, 30);
      const month3End = addDaysIso(month2End, 30);

      markIterationStep(1);
      const baseResult = await runSyntheticReviewCall(hw, patient, {
        startDate: baseStart,
        endDate: month1End,
        timeoutMs: 60000,
      });
      if (!baseResult.tasks) {
        set((s) => ({
          syntheticReviewByHomework: {
            ...s.syntheticReviewByHomework,
            [homeworkId]: {
              loading: false,
              mode: undefined,
              iterationStep: undefined,
              iterationTotal: undefined,
              error:
                baseResult.error ??
                "Couldn't synthesize base homework data for iteration generation.",
              raw: baseResult.raw,
              generatedAt: s.syntheticReviewByHomework[homeworkId]?.generatedAt,
            },
          },
        }));
        return;
      }

      const latest = get().homeworkById[homeworkId];
      if (!latest) return;
      const patchByTaskId = new Map(baseResult.tasks.map((t) => [t.taskId, t]));
      const applyPatch = (tasks: HomeworkTask[], patches: Map<string, (typeof baseResult.tasks)[number]>) =>
        tasks.map((task) => {
          const patch = patches.get(task.id);
          if (!patch) return task;
          return {
            ...task,
            status: patch.status,
            patientResponse: patch.patientResponse ?? task.patientResponse,
            log: patch.log ?? task.log,
          };
        });
      const baseTasks = applyPatch(latest.tasks, patchByTaskId);
      const syntheticTagPrefix = `[cw-synth:${homeworkId}:`;

      const baseAsV1: Homework = {
        ...latest,
        version: 1,
        status: "completed",
        createdAt: baseStart,
        dueAt: month1End,
        reviewedAt: month1End,
        iterationType: "initial",
        tasks: baseTasks,
        iterationNote: `${syntheticTagPrefix}base-v1] synthetic base packet`,
      };

      const v2Id = newId();
      const refinedV2Tasks: HomeworkTask[] = baseTasks.map((t, idx): HomeworkTask => {
        if (idx !== 0) return { ...t, status: "in_progress", outcome: undefined };
        const refinedDetail = [t.detail ?? "", "Refined target for this month."]
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        return {
          ...t,
          title: `${t.title} (refined)`,
          detail: ensureDetailHasLoggingFrequency({
            title: `${t.title} (refined)`,
            detail: refinedDetail || undefined,
            frequency: t.frequency,
            category: t.category,
            expectedLogFormat: t.expectedLogFormat,
          }),
          status: "in_progress",
          outcome: undefined,
        };
      });
      const v2Seed: Homework = {
        ...baseAsV1,
        id: v2Id,
        version: 2,
        status: "completed",
        iterationType: "refine",
        parentId: baseAsV1.id,
        createdAt: month1End,
        dueAt: month2End,
        reviewedAt: month2End,
        title: `${baseAsV1.title} (Synthetic iteration 1)`,
        iterationNote: `${syntheticTagPrefix}iter-1] synthetic history iteration 1`,
        tasks: refinedV2Tasks,
        comments: [],
        links: [],
      };
      markIterationStep(2);
      const v2Result = await runSyntheticReviewCall(v2Seed, patient, {
        startDate: month1End,
        endDate: month2End,
        timeoutMs: 60000,
      });
      if (!v2Result.tasks) {
        throw new Error(v2Result.error ?? "Failed to synthesize iteration v2.");
      }
      const v2Tasks = applyPatch(
        v2Seed.tasks,
        new Map(v2Result.tasks.map((t) => [t.taskId, t])),
      );
      const v2: Homework = { ...v2Seed, tasks: v2Tasks };

      const barrierTask: HomeworkTask = {
        id: newId("t"),
        title: "Barrier reflection check-in",
        category: "follow_up",
        detail: ensureDetailHasLoggingFrequency({
          title: "Barrier reflection check-in",
          detail: "Capture the top barrier and one mitigation step.",
          category: "follow_up",
        }),
        expectedLogFormat: inferExpectedLogFormat({
          title: "Barrier reflection check-in",
          detail: "Capture the top barrier and one mitigation step.",
          category: "follow_up",
        }),
        status: "in_progress",
      };
      const v3Id = newId();
      const v3Seed: Homework = {
        ...baseAsV1,
        id: v3Id,
        version: 3,
        status: "active",
        iterationType: "pivot",
        parentId: v2Id,
        createdAt: month2End,
        dueAt: month3End,
        reviewedAt: undefined,
        title: `${baseAsV1.title} (Synthetic iteration 2)`,
        iterationNote: `${syntheticTagPrefix}iter-2] synthetic history iteration 2`,
        tasks: [...v2Tasks.slice(0, Math.max(1, v2Tasks.length - 1)), barrierTask].map(
          (t) => ({ ...t, status: "in_progress", outcome: undefined }),
        ),
        comments: [],
        links: [],
      };
      markIterationStep(3);
      const v3Result = await runSyntheticReviewCall(v3Seed, patient, {
        startDate: month2End,
        endDate: month3End,
        timeoutMs: 60000,
      });
      if (!v3Result.tasks) {
        throw new Error(v3Result.error ?? "Failed to synthesize iteration v3.");
      }
      const v3Tasks = applyPatch(
        v3Seed.tasks,
        new Map(v3Result.tasks.map((t) => [t.taskId, t])),
      );
      const v3: Homework = { ...v3Seed, tasks: v3Tasks };

      set((s) => {
        const byId = { ...s.homeworkById };
        for (const [id, hwEntry] of Object.entries(byId)) {
          if (id !== homeworkId && hwEntry.iterationNote?.startsWith(syntheticTagPrefix)) {
            delete byId[id];
          }
        }
        byId[homeworkId] = baseAsV1;
        byId[v2Id] = v2;
        byId[v3Id] = v3;

        const audits = { ...s.evaluationAudits };
        delete audits[homeworkId];
        delete audits[v2Id];
        delete audits[v3Id];
        const handoffs = { ...s.evaluationHandoffs };
        delete handoffs[homeworkId];
        delete handoffs[v2Id];
        delete handoffs[v3Id];

        const patch: Partial<DashboardState> = {
          homeworkById: byId,
          evaluationAudits: audits,
          evaluationHandoffs: handoffs,
          syntheticReviewByHomework: {
            ...s.syntheticReviewByHomework,
            [homeworkId]: {
              loading: false,
              mode: undefined,
              iterationStep: undefined,
              iterationTotal: undefined,
              error: undefined,
              raw: [baseResult.raw, v2Result.raw, v3Result.raw].join("\n\n"),
              generatedAt: new Date().toISOString(),
            },
          },
        };
        if (!preserveSelection) {
          patch.selectedHomeworkId = v3Id;
          patch.mainTab = "current";
        }
        return { ...s, ...patch };
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Synthetic iteration generation failed.";
      set((s) => ({
        syntheticReviewByHomework: {
          ...s.syntheticReviewByHomework,
          [homeworkId]: {
            loading: false,
            mode: undefined,
            iterationStep: undefined,
            iterationTotal: undefined,
            error: message,
            raw: s.syntheticReviewByHomework[homeworkId]?.raw,
            generatedAt: s.syntheticReviewByHomework[homeworkId]?.generatedAt,
          },
        },
      }));
    }
  },

  setSectionNote: (homeworkId, category, note) =>
    set((state) => {
      const hw = state.homeworkById[homeworkId];
      if (!hw) return state;
      const sectionNotes = { ...(hw.sectionNotes ?? {}), [category]: note };
      return {
        homeworkById: { ...state.homeworkById, [homeworkId]: { ...hw, sectionNotes } },
      };
    }),

  createAndAssignHomework: (input) => {
    const state = get();
    const archived = archiveActive(state.homeworkById, input.patientId);
    const id = newId();
    const version = nextVersion(archived, input.patientId);
    const homework: Homework = {
      id,
      patientId: input.patientId,
      title: input.title,
      summary: input.summary,
      status: "active",
      version,
      iterationType: "initial",
      clinicianNote: input.clinicianNote,
      createdAt: today(),
      dueAt: input.dueAt,
      tasks: buildTasks(input.tasks),
      comments: [],
      links: [],
    };
    set({
      homeworkById: { ...archived, [id]: homework },
      selectedHomeworkId: id,
      mainTab: "current",
    });
    get().endComposerDraftSession();
    logAction("homework.assign_create", {
      homeworkId: id,
      patientId: input.patientId,
      title: input.title,
      taskCount: input.tasks.length,
    });
    schedulePostAssignSynthesis({
      homeworkId: id,
      patientId: input.patientId,
      isFirstInitialAssign: homework.iterationType === "initial" && version === 1,
    });
    return id;
  },

  refineHomework: (prevId, edits) => {
    const state = get();
    const prev = state.homeworkById[prevId];
    if (!prev) return prevId;
    const archived = archiveActive(state.homeworkById, prev.patientId);
    const id = newId();
    const version = nextVersion(archived, prev.patientId);
    const homework: Homework = {
      id,
      patientId: prev.patientId,
      title: edits.title,
      summary: edits.summary,
      status: "active",
      version,
      iterationType: "refine",
      parentId: prev.id,
      iterationNote: edits.iterationNote,
      clinicianNote: prev.clinicianNote,
      sectionNotes: prev.sectionNotes,
      createdAt: today(),
      dueAt: edits.dueAt,
      tasks: buildTasks(edits.tasks),
      comments: [],
      links: [],
    };
    set({
      homeworkById: { ...archived, [id]: homework },
      selectedHomeworkId: id,
      mainTab: "current",
    });
    get().endComposerDraftSession();
    logAction("homework.assign_refine", {
      homeworkId: id,
      prevHomeworkId: prevId,
      version,
      taskCount: edits.tasks.length,
    });
    schedulePostAssignSynthesis({
      homeworkId: id,
      patientId: prev.patientId,
      isFirstInitialAssign: false,
    });
    return id;
  },

  pivotHomework: (prevId, draft) => {
    const state = get();
    const prev = state.homeworkById[prevId];
    const patientId = prev?.patientId ?? draft.patientId;
    const archived = archiveActive(state.homeworkById, patientId);
    const id = newId();
    const version = nextVersion(archived, patientId);
    const homework: Homework = {
      id,
      patientId,
      title: draft.title,
      summary: draft.summary,
      status: "active",
      version,
      iterationType: "pivot",
      parentId: prev?.id,
      iterationNote: draft.iterationNote,
      clinicianNote: draft.clinicianNote,
      createdAt: today(),
      dueAt: draft.dueAt,
      tasks: buildTasks(draft.tasks),
      comments: [],
      links: [],
    };
    set({
      homeworkById: { ...archived, [id]: homework },
      selectedHomeworkId: id,
      mainTab: "current",
    });
    get().endComposerDraftSession();
    logAction("homework.assign_pivot", {
      homeworkId: id,
      prevHomeworkId: prevId,
      version,
      taskCount: draft.tasks.length,
    });
    schedulePostAssignSynthesis({
      homeworkId: id,
      patientId,
      isFirstInitialAssign: false,
    });
    return id;
  },

  revertToHomework: (prevId, sourceId, iterationNote) => {
    const state = get();
    const prev = state.homeworkById[prevId];
    const source = state.homeworkById[sourceId];
    if (!source) return prevId;
    const patientId = source.patientId;
    const archived = archiveActive(state.homeworkById, patientId);
    const id = newId();
    const version = nextVersion(archived, patientId);
    const homework: Homework = {
      id,
      patientId,
      title: source.title,
      summary: source.summary,
      status: "active",
      version,
      iterationType: "revert",
      parentId: prev?.id,
      revertedFromId: source.id,
      iterationNote: iterationNote ?? `Reverted to v${source.version} — ${source.title}.`,
      clinicianNote: source.clinicianNote,
      sectionNotes: source.sectionNotes,
      createdAt: today(),
      dueAt: source.dueAt,
      tasks: cloneTasks(source.tasks),
      comments: [],
      links: [],
    };
    set({
      homeworkById: { ...archived, [id]: homework },
      selectedHomeworkId: id,
      mainTab: "current",
    });
    get().endComposerDraftSession();
    logAction("homework.assign_revert", {
      homeworkId: id,
      prevHomeworkId: prevId,
      sourceHomeworkId: sourceId,
      version,
    });
    schedulePostAssignSynthesis({
      homeworkId: id,
      patientId,
      isFirstInitialAssign: false,
    });
    return id;
  },

  threadKey: () => {
    const s = get();
    return `${s.selectedPatientId}::${s.selectedHomeworkId ?? "current"}`;
  },

  appendChatMessage: (msg) =>
    set((state) => {
      const key = `${state.selectedPatientId}::${state.selectedHomeworkId ?? "current"}`;
      const thread = state.chatThreads[key] ?? [];
      return { chatThreads: { ...state.chatThreads, [key]: [...thread, msg] } };
    }),

  updateChatMessage: (id, patch) =>
    set((state) => {
      const key = `${state.selectedPatientId}::${state.selectedHomeworkId ?? "current"}`;
      const thread = state.chatThreads[key] ?? [];
      return {
        chatThreads: {
          ...state.chatThreads,
          [key]: thread.map((m) => (m.id === id ? { ...m, ...patch } : m)),
        },
      };
    }),

  setSectionOpen: (key, open) =>
    set((s) => ({ sectionOpen: { ...s.sectionOpen, [key]: open } })),

  setTaskOpen: (id, open) =>
    set((s) => ({ taskOpen: { ...s.taskOpen, [id]: open } })),

  setHighlightedRef: (ref) => set({ highlightedRef: ref }),

  setActiveSectionCategory: (cat) => set({ activeSectionCategory: cat }),

  openSectionAndScroll: (hwId, category, taskRef) => {
    const state = get();
    const hw = state.homeworkById[hwId];
    const isCard = state.uiDensity === "card";

    const resolveTaskRef = (): string | undefined => {
      if (taskRef) return taskRef;
      if (!hw) return undefined;
      const first = hw.tasks.find((t) => t.category === category);
      if (!first) return undefined;
      return taskRefId(hw, first);
    };

    const resolvedRef = resolveTaskRef();

    if (isCard && hw && resolvedRef) {
      const task = orderedTasks(hw).find(
        (t) => taskRefId(hw, t) === resolvedRef,
      );
      if (task) {
        set({ cardExpandedTaskId: task.id, activeSectionCategory: category });
        requestAnimationFrame(() => {
          const el = document.querySelector(
            `[data-ref="task:${resolvedRef}"]`,
          );
          el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        });
        return;
      }
    }

    const key = `${hwId}:${category}`;
    set((s) => ({
      sectionOpen: { ...s.sectionOpen, [key]: true },
      activeSectionCategory: category,
    }));
    if (resolvedRef && hw) {
      const task = orderedTasks(hw).find(
        (t) => taskRefId(hw, t) === resolvedRef,
      );
      if (task) {
        set((s) => ({ taskOpen: { ...s.taskOpen, [task.id]: true } }));
      }
    }
    requestAnimationFrame(() => {
      const sel = resolvedRef
        ? `[data-ref="task:${resolvedRef}"]`
        : `[data-ref="section:${category}"]`;
      const el = document.querySelector(sel);
      el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  },

  setPageBrief: (key, brief) =>
    set((s) => ({ pageBriefs: { ...s.pageBriefs, [key]: brief } })),

  applyProposalToDraft: (proposal) => {
    const state = get();
    const patientId = state.selectedPatientId;
    const seed: CreateDraftSeed = {
      title: proposal.title,
      summary: proposal.summary,
      clinicianNote: proposal.clinicianNote,
      dueAt: proposal.dueAt,
      tasks: proposal.tasks,
    };
    if (proposal.kind === "create") {
      set({
        phase: "create",
        createDraftSeed: seed,
        iterateDraftSeed: null,
        composerDraftActive: true,
      });
      logAction("ai.proposal.apply_to_draft", {
        kind: proposal.kind,
        title: proposal.title,
        taskCount: proposal.tasks.length,
      });
      return;
    }
    let revertSourceId: string | undefined;
    if (proposal.kind === "revert" && proposal.revertToVersion != null) {
      const src = Object.values(state.homeworkById).find(
        (h) => h.patientId === patientId && h.version === proposal.revertToVersion,
      );
      revertSourceId = src?.id;
    }
    set({
      phase: "iterate",
      iterateDraftSeed: {
        mode: proposal.kind === "refine" ? "refine" : proposal.kind === "pivot" ? "pivot" : "revert",
        composer: seed,
        iterationNote: proposal.iterationNote,
        revertSourceId,
      },
      createDraftSeed: null,
      composerDraftActive: true,
      iterateEditTarget: "workspace",
    });
    logAction("ai.proposal.apply_to_draft", {
      kind: proposal.kind,
      title: proposal.title,
      taskCount: proposal.tasks.length,
      iterateMode: proposal.kind === "refine" ? "refine" : proposal.kind === "pivot" ? "pivot" : "revert",
    });
  },

  clearDraftSeeds: () => set({ createDraftSeed: null, iterateDraftSeed: null }),

  setComposerOpen: (open) => set({ composerOpen: open }),

  openComposer: (intent) =>
    set({
      composerOpen: true,
      composerIntent: { ...intent, nonce: intent.nonce ?? Date.now() },
    }),

  closeComposer: () => set({ composerOpen: false, composerIntent: null }),

  setEvaluateFocusCategory: (cat) => set({ evaluateFocusCategory: cat }),

  setEvaluateReviewTaskId: (taskId) => set({ evaluateReviewTaskId: taskId }),

  setCardExpandedTaskId: (taskId) => set({ cardExpandedTaskId: taskId }),

  initEvaluateReviewTask: (homeworkId) => {
    const state = get();
    const hw = state.homeworkById[homeworkId];
    if (!hw || hw.tasks.length === 0) {
      set({ evaluateReviewTaskId: null });
      return;
    }
    const ordered = orderedTasks(hw);
    const firstMissing = ordered.find(
      (t) => !(t.outcome ?? "").trim(),
    );
    set({ evaluateReviewTaskId: (firstMissing ?? ordered[0]).id });
  },

  goToEvaluateReviewTask: (delta) => {
    const state = get();
    const hw = focusedHomeworkForState(state);
    if (!hw) return;
    const ordered = orderedTasks(hw);
    if (ordered.length === 0) return;
    const currentIdx = ordered.findIndex(
      (t) => t.id === state.evaluateReviewTaskId,
    );
    const nextIdx =
      currentIdx < 0
        ? 0
        : Math.max(0, Math.min(ordered.length - 1, currentIdx + delta));
    const nextTask = ordered[nextIdx];
    if (!nextTask || nextTask.id === state.evaluateReviewTaskId) return;
    set({ evaluateReviewTaskId: nextTask.id });
    logAction("eval.review_task_nav", {
      homeworkId: hw.id,
      delta,
      taskId: nextTask.id,
      taskIndex: nextIdx,
      taskCount: ordered.length,
    });
  },

  addTaskInPlace: (homeworkId, partial) => {
    const id = newId("t");
    set((state) => {
      const hw = state.homeworkById[homeworkId];
      if (!hw) return state;
      const task: HomeworkTask = {
        id,
        title: partial.title ?? "",
        category: partial.category,
        frequency: partial.frequency,
        learningMaterial: partial.learningMaterial,
        detail: ensureDetailHasLoggingFrequency(partial),
        explanation: partial.explanation,
        expectedLogFormat: inferExpectedLogFormat(partial),
        status: "pending",
      };
      return {
        homeworkById: {
          ...state.homeworkById,
          [homeworkId]: { ...hw, tasks: [...hw.tasks, task] },
        },
      };
    });
    return id;
  },

  updateTaskInPlace: (homeworkId, taskId, patch) =>
    set((state) => {
      const hw = state.homeworkById[homeworkId];
      if (!hw) return state;
      return {
        homeworkById: {
          ...state.homeworkById,
          [homeworkId]: {
            ...hw,
            tasks: hw.tasks.map((t) => {
              if (t.id !== taskId) return t;
              const merged = { ...t, ...patch };
              return {
                ...merged,
                expectedLogFormat: inferExpectedLogFormat(merged),
                detail: ensureDetailHasLoggingFrequency(merged),
              };
            }),
          },
        },
      };
    }),

  removeTaskInPlace: (homeworkId, taskId) =>
    set((state) => {
      const hw = state.homeworkById[homeworkId];
      if (!hw) return state;
      const tasks = hw.tasks.filter((t) => t.id !== taskId);
      const updatedHw = { ...hw, tasks };

      let activeModal = state.activeModal;
      if (
        activeModal &&
        (activeModal.kind === "taskEdit" || activeModal.kind === "taskDetail") &&
        activeModal.taskId === taskId
      ) {
        activeModal = null;
      }

      const cardExpandedTaskId =
        state.cardExpandedTaskId === taskId ? null : state.cardExpandedTaskId;

      let evaluateReviewTaskId = state.evaluateReviewTaskId;
      if (evaluateReviewTaskId === taskId) {
        const ordered = orderedTasks(updatedHw);
        if (ordered.length === 0) {
          evaluateReviewTaskId = null;
        } else {
          const firstMissing = ordered.find((t) => !(t.outcome ?? "").trim());
          evaluateReviewTaskId = (firstMissing ?? ordered[0]).id;
        }
      }

      let composerOpen = state.composerOpen;
      let composerIntent = state.composerIntent;
      if (composerIntent?.kind === "task" && composerIntent.targetId === taskId) {
        composerIntent = null;
        composerOpen = false;
      }

      return {
        homeworkById: {
          ...state.homeworkById,
          [homeworkId]: updatedHw,
        },
        activeModal,
        cardExpandedTaskId,
        evaluateReviewTaskId,
        composerOpen,
        composerIntent,
      };
    }),

  updatePacketHeader: (homeworkId, patch) =>
    set((state) => {
      const hw = state.homeworkById[homeworkId];
      if (!hw) return state;
      return {
        homeworkById: {
          ...state.homeworkById,
          [homeworkId]: { ...hw, ...patch },
        },
      };
    }),

  applyAiActions: (homeworkId, actions, messageId) => {
    const state = get();
    const hw = state.homeworkById[homeworkId];
    if (!hw || actions.length === 0) return null;

    const snapshot: HomeworkSnapshot = {
      homeworkId,
      homework: cloneHomework(hw),
    };

    const {
      addTaskInPlace,
      updateTaskInPlace,
      removeTaskInPlace,
      toggleTask,
      setTaskOutcome,
      setSectionNote,
      updatePacketHeader,
    } = get();

    const normalized = normalizeActionsForHomework(hw, actions);
    let applied = 0;
    let skipped = 0;

    for (const action of normalized) {
      const latest = get().homeworkById[homeworkId];
      if (!latest) break;

      switch (action.op) {
        case "add_task":
          addTaskInPlace(homeworkId, {
            title: action.title,
            category: action.category,
            frequency: action.frequency,
            learningMaterial: action.learningMaterial,
            detail: action.detail,
            explanation: action.explanation,
            expectedLogFormat: action.expectedLogFormat,
          });
          applied += 1;
          break;
        case "update_task": {
          const taskId = resolveTaskId(latest, action.ref);
          if (taskId) {
            updateTaskInPlace(homeworkId, taskId, action.patch);
            applied += 1;
          } else skipped += 1;
          break;
        }
        case "remove_task": {
          const taskId = resolveTaskId(latest, action.ref);
          if (taskId) {
            removeTaskInPlace(homeworkId, taskId);
            applied += 1;
          } else skipped += 1;
          break;
        }
        case "toggle_task_status": {
          const taskId = resolveTaskId(latest, action.ref);
          if (taskId) {
            toggleTask(homeworkId, taskId, action.status);
            applied += 1;
          } else skipped += 1;
          break;
        }
        case "set_task_outcome": {
          const taskId = resolveTaskId(latest, action.ref);
          if (taskId) {
            setTaskOutcome(homeworkId, taskId, action.outcome);
            applied += 1;
          } else skipped += 1;
          break;
        }
        case "set_section_note":
          setSectionNote(homeworkId, action.category, action.note);
          applied += 1;
          break;
        case "update_packet_header":
          updatePacketHeader(homeworkId, action.patch);
          applied += 1;
          break;
        default:
          skipped += 1;
      }
    }

    if (applied > 0) {
      if (messageId) {
        set((s) => ({
          homeworkApplyByMessageId: {
            ...s.homeworkApplyByMessageId,
            [messageId]: {
              homeworkId,
              applied,
              skipped,
              snapshot,
              undone: false,
            },
          },
        }));
      }
      logAction("ai.actions.apply_homework", {
        homeworkId,
        messageId,
        applied,
        skipped,
        ops: summarizeAiActionOps(actions),
      });
    }

    return { snapshot, applied, skipped };
  },

  restoreHomeworkSnapshot: (snapshot, messageId) => {
    set((state) => {
      const next: Partial<DashboardState> = {
        homeworkById: {
          ...state.homeworkById,
          [snapshot.homeworkId]: cloneHomework(snapshot.homework),
        },
      };
      if (messageId && state.homeworkApplyByMessageId[messageId]) {
        next.homeworkApplyByMessageId = {
          ...state.homeworkApplyByMessageId,
          [messageId]: {
            ...state.homeworkApplyByMessageId[messageId],
            undone: true,
          },
        };
      }
      return next;
    });
    logAction("ai.actions.undo_homework", {
      homeworkId: snapshot.homeworkId,
      messageId,
    });
  },

  setDraftComposerSnapshot: (composer) => set({ draftComposerSnapshot: composer }),

  endComposerDraftSession: () =>
    set({
      composerDraftActive: false,
      draftComposerSnapshot: null,
      createDraftSeed: null,
      iterateDraftSeed: null,
      createDraftActionRequest: null,
      iterateDraftActionRequest: null,
    }),

  requestCreateDraftActions: (actions, messageId) => {
    set({
      createDraftActionRequest: { nonce: Date.now(), actions, messageId },
    });
    logAction("ai.draft.auto_apply", {
      target: "create",
      messageId,
      ops: summarizeAiActionOps(actions),
    });
  },

  requestIterateDraftActions: (actions, messageId) => {
    set({
      iterateDraftActionRequest: { nonce: Date.now(), actions, messageId },
    });
    logAction("ai.draft.auto_apply", {
      target: "iterate",
      messageId,
      ops: summarizeAiActionOps(actions),
    });
  },

  restoreCreateDraftComposer: (snapshot, messageId) => {
    set((state) => {
      const next: Partial<DashboardState> = {
        createDraftRestoreRequest: { nonce: Date.now(), snapshot, messageId },
      };
      if (messageId && state.draftApplyByMessageId[messageId]) {
        next.draftApplyByMessageId = {
          ...state.draftApplyByMessageId,
          [messageId]: {
            ...state.draftApplyByMessageId[messageId],
            undone: true,
          },
        };
      }
      return next;
    });
    logAction("ai.draft.undo", { target: "create", messageId });
  },

  restoreIterateDraftComposer: (snapshot, messageId) => {
    set((state) => {
      const next: Partial<DashboardState> = {
        iterateDraftRestoreRequest: { nonce: Date.now(), snapshot, messageId },
      };
      if (messageId && state.draftApplyByMessageId[messageId]) {
        next.draftApplyByMessageId = {
          ...state.draftApplyByMessageId,
          [messageId]: {
            ...state.draftApplyByMessageId[messageId],
            undone: true,
          },
        };
      }
      return next;
    });
    logAction("ai.draft.undo", { target: "iterate", messageId });
  },

  clearDraftApply: (messageId) =>
    set((state) => {
      const { [messageId]: _removed, ...rest } = state.draftApplyByMessageId;
      return { draftApplyByMessageId: rest };
    }),

  applyAiActionsToCreateDraft: (actions) => {
    const state = get();
    const seed = state.createDraftSeed;
    if (!seed) return null;
    const composer: ComposerValue = {
      title: seed.title,
      summary: seed.summary,
      clinicianNote: seed.clinicianNote ?? "",
      dueAt: seed.dueAt,
      tasks: seed.tasks.map((t, i) => ({
        id: `seed_${i}`,
        title: t.title,
        category: t.category,
        frequency: t.frequency,
        learningMaterial: t.learningMaterial,
        detail: t.detail,
        explanation: t.explanation,
        expectedLogFormat: t.expectedLogFormat,
      })),
    };
    const result = applyActionsToComposer(composer, actions);
    const nextSeed = composerToCreateDraftSeed(result.composer);
    set({
      createDraftSeed: nextSeed,
      draftComposerSnapshot: result.composer,
    });
    return { applied: result.applied, skipped: result.skipped };
  },

  restoreCreateDraftSeed: (seed) =>
    set({
      createDraftSeed: JSON.parse(JSON.stringify(seed)) as CreateDraftSeed,
    }),

  addAiContext: (payload) =>
    set((state) => {
      const key = aiContextKey(payload);
      if (state.aiContextItems.some((item) => aiContextKey(item) === key)) {
        return { aiDrawerOpen: true };
      }
      return {
        aiContextItems: [...state.aiContextItems, payload],
        aiDrawerOpen: true,
      };
    }),

  removeAiContext: (key) =>
    set((state) => ({
      aiContextItems: state.aiContextItems.filter(
        (item) => aiContextKey(item) !== key,
      ),
    })),

  clearAiContext: () => set({ aiContextItems: [] }),

  setHistoryOpen: (open) => set({ historyOpen: open }),


  setTutorialOpen: (open) => set({ tutorialOpen: open }),

  setUiDensity: (density) => {
    const prev = get().uiDensity;
    saveUiDensity(density);
    set({ uiDensity: density });
    logAction("ui.density_change", { from: prev, to: density });
  },

  toggleUiDensity: () => {
    const order: UiDensity[] = ["standard", "concise", "card"];
    const current = get().uiDensity;
    const idx = order.indexOf(current);
    const next = order[(idx + 1) % order.length] ?? "standard";
    saveUiDensity(next);
    set({ uiDensity: next });
  },

  openModal: (modal) => set({ activeModal: modal }),
  closeModal: () => set({ activeModal: null }),

  requestEvaluationBrief: async (homeworkId, opts) => {
    const state = get();
    const hw = state.homeworkById[homeworkId];
    if (!hw) return;
    const existing = state.evaluationBriefs[homeworkId];
    if (!opts?.force && existing?.loading) return;
    if (!opts?.force && existing?.brief) return;
    const patient = state.patients.find((p) => p.id === hw.patientId);
    set((s) => ({
      evaluationBriefs: {
        ...s.evaluationBriefs,
        [homeworkId]: { brief: existing?.brief, loading: true },
      },
    }));
    const result = await runBriefCall(hw, patient);
    const errorMsg =
      result.error ??
      (result.brief
        ? undefined
        : "Couldn't parse the brief response. Try regenerate.");
    set((s) => ({
      evaluationBriefs: {
        ...s.evaluationBriefs,
        [homeworkId]: {
          brief: result.brief ?? undefined,
          loading: false,
          error: errorMsg,
          raw: result.raw,
        },
      },
    }));
  },

  acceptSectionVerdict: (homeworkId, category, text) => {
    set((s) => {
      const trimmed = text.trim();
      const forHw = { ...(s.acceptedSectionVerdicts[homeworkId] ?? {}) };
      if (!trimmed) {
        delete forHw[category];
      } else {
        forHw[category] = trimmed;
      }

      const hw = s.homeworkById[homeworkId];
      let homeworkById = s.homeworkById;
      if (hw) {
        const verdicts = { ...(hw.sectionVerdicts ?? {}) };
        if (!trimmed) {
          delete verdicts[category];
        } else {
          const briefSection = s.evaluationBriefs[homeworkId]?.brief?.sections.find(
            (sv) => sv.category === category,
          );
          verdicts[category] = {
            text: trimmed,
            acceptedAt: today(),
            source: "clinician",
            ...(briefSection?.status ? { status: briefSection.status } : {}),
          };
        }
        homeworkById = {
          ...s.homeworkById,
          [homeworkId]: { ...hw, sectionVerdicts: verdicts },
        };
      }

      return {
        acceptedSectionVerdicts: {
          ...s.acceptedSectionVerdicts,
          [homeworkId]: forHw,
        },
        homeworkById,
      };
    });
    logAction("eval.verdict.accept", {
      homeworkId,
      category,
      textLength: text.trim().length,
    });
  },

  clearAcceptedSectionVerdict: (homeworkId, category) =>
    set((s) => {
      const forHw = { ...(s.acceptedSectionVerdicts[homeworkId] ?? {}) };
      delete forHw[category];

      const hw = s.homeworkById[homeworkId];
      let homeworkById = s.homeworkById;
      if (hw && hw.sectionVerdicts && hw.sectionVerdicts[category]) {
        const verdicts = { ...hw.sectionVerdicts };
        delete verdicts[category];
        homeworkById = {
          ...s.homeworkById,
          [homeworkId]: { ...hw, sectionVerdicts: verdicts },
        };
      }

      return {
        acceptedSectionVerdicts: {
          ...s.acceptedSectionVerdicts,
          [homeworkId]: forHw,
        },
        homeworkById,
      };
    }),

  dismissTaskDraft: (homeworkId, taskId) => {
    set((s) => ({
      dismissedTaskDrafts: {
        ...s.dismissedTaskDrafts,
        [homeworkId]: {
          ...(s.dismissedTaskDrafts[homeworkId] ?? {}),
          [taskId]: true,
        },
      },
    }));
    logAction("eval.task_draft.dismiss", { homeworkId, taskId });
  },

  restoreTaskDraft: (homeworkId, taskId) =>
    set((s) => {
      const forHw = { ...(s.dismissedTaskDrafts[homeworkId] ?? {}) };
      delete forHw[taskId];
      return {
        dismissedTaskDrafts: {
          ...s.dismissedTaskDrafts,
          [homeworkId]: forHw,
        },
      };
    }),

  requestOutcomeAudit: async (homeworkId) => {
    const state = get();
    const hw = state.homeworkById[homeworkId];
    if (!hw) return;
    const existing = state.evaluationAudits[homeworkId];
    if (existing?.loading) return;
    const patient = state.patients.find((p) => p.id === hw.patientId);
    set((s) => ({
      evaluationAudits: {
        ...s.evaluationAudits,
        [homeworkId]: { audit: existing?.audit, loading: true },
      },
    }));
    const result = await runAuditCall(hw, patient);
    const errorMsg =
      result.error ??
      (result.audit
        ? undefined
        : "Couldn't parse the audit response. Try recheck.");
    set((s) => ({
      evaluationAudits: {
        ...s.evaluationAudits,
        [homeworkId]: {
          audit: result.audit ?? undefined,
          loading: false,
          error: errorMsg,
        },
      },
    }));
  },

  dismissAuditFlag: (homeworkId, taskId) => {
    set((s) => ({
      dismissedAuditFlags: {
        ...s.dismissedAuditFlags,
        [homeworkId]: {
          ...(s.dismissedAuditFlags[homeworkId] ?? {}),
          [taskId]: true,
        },
      },
    }));
    logAction("eval.audit_flag.dismiss", { homeworkId, taskId });
  },

  requestVisitHandoff: async (homeworkId) => {
    const state = get();
    const hw = state.homeworkById[homeworkId];
    if (!hw) return;
    const existing = state.evaluationHandoffs[homeworkId];
    if (existing?.loading) return;
    const patient = state.patients.find((p) => p.id === hw.patientId);
    set((s) => ({
      evaluationHandoffs: {
        ...s.evaluationHandoffs,
        [homeworkId]: { handoff: existing?.handoff, loading: true },
      },
    }));
    const result = await runHandoffCall(hw, patient);
    const errorMsg =
      result.error ??
      (result.handoff
        ? undefined
        : "Couldn't parse the handoff response. Try regenerate.");
    set((s) => ({
      evaluationHandoffs: {
        ...s.evaluationHandoffs,
        [homeworkId]: {
          handoff: result.handoff ?? undefined,
          loading: false,
          error: errorMsg,
        },
      },
    }));
  },

  seedIterateFromHandoff: (homeworkId) => {
    const state = get();
    const hw = state.homeworkById[homeworkId];
    const handoff = state.evaluationHandoffs[homeworkId]?.handoff;
    if (!hw || !handoff) return false;
    const verbByTask = new Map<string, { verb: "keep" | "adjust" | "drop"; note?: string }>();
    for (const item of handoff.carryForward) {
      verbByTask.set(item.taskId, { verb: item.verb, note: item.note });
    }
    const seededTasks: { title: string; category: TaskCategory; detail?: string }[] = [];
    for (const t of hw.tasks) {
      const cf = verbByTask.get(t.id);
      // Tasks without an explicit carry-forward decision default to "keep".
      const verb = cf?.verb ?? "keep";
      if (verb === "drop") continue;
      const baseDetail = (t.detail ?? "").trim();
      const adjustNote = verb === "adjust" && cf?.note ? cf.note.trim() : "";
      const detail = [adjustNote ? `Adjust: ${adjustNote}` : "", baseDetail]
        .filter(Boolean)
        .join(" — ");
      const entry: { title: string; category: TaskCategory; detail?: string } = {
        title: t.title,
        category: t.category,
      };
      if (detail) entry.detail = detail;
      seededTasks.push(entry);
    }

    const defaultDue = (() => {
      const d = new Date();
      d.setDate(d.getDate() + 28);
      return d.toISOString().slice(0, 10);
    })();

    const drops = handoff.carryForward.filter((c) => c.verb === "drop").length;
    const adjusts = handoff.carryForward.filter((c) => c.verb === "adjust").length;
    const noteParts: string[] = [];
    if (adjusts > 0) noteParts.push(`adjust ${adjusts} task${adjusts === 1 ? "" : "s"}`);
    if (drops > 0) noteParts.push(`drop ${drops} task${drops === 1 ? "" : "s"}`);
    const iterationNote = noteParts.length
      ? `Carry forward from v${hw.version} — ${noteParts.join(", ")}.`
      : `Carry forward from v${hw.version}.`;

    set({
      phase: "iterate",
      iterateDraftSeed: {
        mode: "refine",
        composer: {
          title: hw.title,
          summary: hw.summary,
          clinicianNote: hw.clinicianNote,
          dueAt: defaultDue,
          tasks: seededTasks,
        },
        iterationNote,
        source: "handoff",
      },
      createDraftSeed: null,
    });
    return true;
  },

  setEvaluationSummary: (homeworkId) =>
    set((s) => {
      const hw = s.homeworkById[homeworkId];
      if (!hw) return s;
      const brief = s.evaluationBriefs[homeworkId]?.brief;
      const headline = brief?.headline?.trim() ?? hw.evaluationSummary?.headline;
      const discussionTopics =
        brief?.discussionTopics && brief.discussionTopics.length > 0
          ? brief.discussionTopics.map((d) => {
              const t: { text: string; refTag?: string } = { text: d.text };
              if (d.refTag) t.refTag = d.refTag;
              return t;
            })
          : hw.evaluationSummary?.discussionTopics;
      const summary = {
        ...(headline ? { headline } : {}),
        ...(discussionTopics && discussionTopics.length > 0
          ? { discussionTopics }
          : {}),
        reviewedAt: today(),
      };
      return {
        homeworkById: {
          ...s.homeworkById,
          [homeworkId]: { ...hw, evaluationSummary: summary },
        },
      };
    }),

  finishEvaluateMoveToIterate: (homeworkId) => {
    // Persist the latest brief headline + topics onto the homework, then
    // switch phase. Accepted section verdicts are already persisted by
    // acceptSectionVerdict.
    get().setEvaluationSummary(homeworkId);
    set({ phase: "iterate" });
  },

  requestIterationSuggestion: async (homeworkId, opts) => {
    const state = get();
    const hw = state.homeworkById[homeworkId];
    if (!hw) return;
    const existing = state.iterationSuggestions[homeworkId];
    if (!opts?.force && existing?.loading) return;
    if (!opts?.force && existing?.suggestion) return;
    const patient = state.patients.find((p) => p.id === hw.patientId);
    set((s) => ({
      iterationSuggestions: {
        ...s.iterationSuggestions,
        [homeworkId]: { suggestion: existing?.suggestion, loading: true },
      },
    }));
    const result = await runSuggestionCall(hw, patient);
    const errorMsg =
      result.error ??
      (result.suggestion
        ? undefined
        : "Couldn't parse the iteration suggestion. Try regenerate.");
    set((s) => ({
      iterationSuggestions: {
        ...s.iterationSuggestions,
        [homeworkId]: {
          suggestion: result.suggestion ?? undefined,
          loading: false,
          error: errorMsg,
          raw: result.raw,
        },
      },
    }));
  },
};
});

export function useSelectedPatient(): Patient | undefined {
  return useDashboardStore((s) => s.patients.find((p) => p.id === s.selectedPatientId));
}

export function useHomeworkForSelectedPatient(): Homework[] {
  return useDashboardStore((s) =>
    Object.values(s.homeworkById)
      .filter((hw) => hw.patientId === s.selectedPatientId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.version - b.version),
  );
}

export function useCurrentHomework(): Homework | undefined {
  return useDashboardStore((s) =>
    Object.values(s.homeworkById).find(
      (hw) => hw.patientId === s.selectedPatientId && hw.status === "active",
    ),
  );
}

/** The homework the right column is operating on: prefer explicit selection,
 *  otherwise fall back to the patient's current active homework. */
export function useFocusedHomework(): Homework | undefined {
  return useDashboardStore(focusedHomeworkForState);
}

function focusedHomeworkForState(s: DashboardState): Homework | undefined {
  if (s.selectedHomeworkId && s.homeworkById[s.selectedHomeworkId]) {
    return s.homeworkById[s.selectedHomeworkId];
  }
  return Object.values(s.homeworkById).find(
    (hw) => hw.patientId === s.selectedPatientId && hw.status === "active",
  );
}
