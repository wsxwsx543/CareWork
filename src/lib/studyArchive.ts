import { useDashboardStore } from "@/state/useDashboardStore";
import type { ChatMessage, Homework, Patient } from "@/types";
import {
  appendMouseInteractionLog,
  clearMouseInteractionLogs,
  type MouseInteractionLogEntry,
} from "@/lib/mouseInteractionLog";
import { clearUserActionLogs } from "@/lib/userActionLog";

const ARCHIVE_KEY = "carework.studyArchive.v2";
const MAX_LOCAL_RECORDS = 2000;
/**
 * Hard ceiling (in serialized bytes) for the local archive mirror. This key
 * used to grow without bound (full-state snapshot on every store change,
 * capped only by record *count*), which could blow past the browser's
 * per-origin localStorage quota. Once that happens, `localStorage.setItem`
 * throws for *every* key on the origin — including `carework.mouseInteractionLogs.v1`
 * and `carework.userActions.v1`, whose writers swallow the error silently.
 * That silently truncates those interaction logs, even though the app itself keeps working fine (its state lives in
 * memory, not localStorage). Keeping this archive well under budget leaves
 * headroom for those logs to always be writable.
 */
const MAX_ARCHIVE_BYTES = 2_000_000;
const CLICK_FLUSH_DEBOUNCE_MS = 800;

interface StudySnapshot {
  patients: Patient[];
  homeworkById: Record<string, Homework>;
  chatThreads: ReturnType<typeof useDashboardStore.getState>["chatThreads"];
  clinicianNotesIndex: {
    patientId: string;
    patientName?: string;
    homeworkId: string;
    homeworkTitle: string;
    homeworkVersion: number;
    homeworkIterationType: string;
    taskId: string;
    taskTitle: string;
    note: string;
  }[];
}

interface MouseInteractionRecord extends MouseInteractionLogEntry {
  kind: "mouse_click";
}

interface SnapshotArchiveRecord {
  kind: "snapshot";
  ts: string;
  sessionId: string;
  snapshot: StudySnapshot;
}

type StudyArchiveRecord = SnapshotArchiveRecord | MouseInteractionRecord;

let initialized = false;
let lastSnapshotSig = "";
let clickFlushTimer: number | null = null;
let clickQueue: MouseInteractionRecord[] = [];

function safeReadArchive(): StudyArchiveRecord[] {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StudyArchiveRecord[]) : [];
  } catch {
    return [];
  }
}

function recordByteLength(record: StudyArchiveRecord): number {
  try {
    return JSON.stringify(record).length;
  } catch {
    return 0;
  }
}

function safeWriteArchive(records: StudyArchiveRecord[]) {
  const capped = records.slice(-MAX_LOCAL_RECORDS);
  // Keep the newest records and drop oldest ones until we're under the byte
  // budget, so this key can never grow large enough to threaten the
  // origin's overall localStorage quota.
  const kept: StudyArchiveRecord[] = [];
  let bytes = 2; // "[]"
  for (let i = capped.length - 1; i >= 0; i--) {
    const size = recordByteLength(capped[i]);
    if (bytes + size > MAX_ARCHIVE_BYTES && kept.length > 0) break;
    kept.unshift(capped[i]);
    bytes += size + 1;
  }
  try {
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(kept));
  } catch {
    // Still over budget (e.g. other keys already consumed the origin's
    // quota) — drop this write rather than risk repeatedly failing and
    // crowding out the interaction-log writers.
  }
}

function lightenChatMessageForLocalStorage(message: ChatMessage): ChatMessage {
  const MAX_CONTENT_CHARS = 400;
  return {
    ...message,
    content:
      message.content.length > MAX_CONTENT_CHARS
        ? `${message.content.slice(0, MAX_CONTENT_CHARS)}…`
        : message.content,
    proposal: undefined,
    actions: undefined,
    attachments: undefined,
  };
}

function lightenHomeworkForLocalStorage(hw: Homework): Homework {
  // The per-day patient log is the single biggest recurring source of bloat
  // (potentially dozens of entries per task, per homework version); this
  // local mirror only needs to reflect rough state over time.
  return { ...hw, tasks: hw.tasks.map((task) => ({ ...task, log: undefined })) };
}

function lightenSnapshotForLocalStorage(snapshot: StudySnapshot): StudySnapshot {
  const homeworkById: Record<string, Homework> = {};
  for (const [id, hw] of Object.entries(snapshot.homeworkById)) {
    homeworkById[id] = lightenHomeworkForLocalStorage(hw);
  }
  const chatThreads: StudySnapshot["chatThreads"] = {};
  for (const [threadId, messages] of Object.entries(snapshot.chatThreads)) {
    chatThreads[threadId] = messages.map(lightenChatMessageForLocalStorage);
  }
  return { ...snapshot, homeworkById, chatThreads };
}

function lightenRecordForLocalStorage(record: StudyArchiveRecord): StudyArchiveRecord {
  if (record.kind !== "snapshot") return record;
  return { ...record, snapshot: lightenSnapshotForLocalStorage(record.snapshot) };
}

function persistRecord(record: StudyArchiveRecord) {
  // Mirror the full-fidelity record to disk (dev server) first — this copy
  // is not subject to localStorage's quota at all.
  void mirrorToLocalFile(record);
  const existing = safeReadArchive();
  existing.push(lightenRecordForLocalStorage(record));
  safeWriteArchive(existing);
}

async function mirrorToLocalFile(record: StudyArchiveRecord) {
  try {
    await fetch("/api/local-archive", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
      keepalive: true,
    });
  } catch {
    // Dev server may be unavailable; keep localStorage as fallback.
  }
}

function createSnapshot(): StudySnapshot {
  const state = useDashboardStore.getState();
  const patientById = new Map(state.patients.map((p) => [p.id, p]));
  const clinicianNotesIndex = Object.values(state.homeworkById)
    .flatMap((hw) =>
      hw.tasks
        .map((task) => ({
          hw,
          task,
          note: (task.outcome ?? "").trim(),
        }))
        .filter((row) => !!row.note),
    )
    .map(({ hw, task, note }) => ({
      patientId: hw.patientId,
      patientName: patientById.get(hw.patientId)?.name,
      homeworkId: hw.id,
      homeworkTitle: hw.title,
      homeworkVersion: hw.version,
      homeworkIterationType: hw.iterationType,
      taskId: task.id,
      taskTitle: task.title,
      note,
    }));
  return {
    patients: state.patients,
    homeworkById: state.homeworkById,
    chatThreads: state.chatThreads,
    clinicianNotesIndex,
  };
}

function snapshotSignature(snapshot: StudySnapshot): string {
  try {
    return JSON.stringify(snapshot);
  } catch {
    return `${snapshot.patients.length}:${Object.keys(snapshot.homeworkById).length}:${Object.keys(snapshot.chatThreads).length}`;
  }
}

function inferPrototypeFunction(phase: string | null, mainTab: string): string {
  if (phase === "create") return "create_homework";
  if (phase === "evaluate") return "evaluate_homework";
  if (phase === "iterate") return "iterate_homework";
  if (mainTab === "history") return "history_review";
  return "current_homework_workflow";
}

function focusedHomeworkForState(
  state: ReturnType<typeof useDashboardStore.getState>,
): Homework | undefined {
  if (state.selectedHomeworkId && state.homeworkById[state.selectedHomeworkId]) {
    return state.homeworkById[state.selectedHomeworkId];
  }
  return Object.values(state.homeworkById).find(
    (hw) => hw.patientId === state.selectedPatientId && hw.status === "active",
  );
}

function cleanText(raw?: string | null, maxLen = 120): string | undefined {
  const value = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!value) return undefined;
  return value.length <= maxLen ? value : `${value.slice(0, maxLen - 1)}…`;
}

function resolveClickTarget(node: Element): MouseInteractionRecord["target"] {
  const el = node.closest(
    [
      "[data-track-action]",
      "button",
      "a",
      "input[type='button']",
      "input[type='submit']",
      "[role='button']",
    ].join(","),
  ) as Element | null;
  const target = el ?? node;
  const role = target.getAttribute("role") ?? undefined;
  const action = cleanText(
    target.getAttribute("data-track-action") ??
      target.getAttribute("aria-label") ??
      target.getAttribute("title") ??
      target.getAttribute("name") ??
      target.id ??
      target.textContent,
    140,
  );
  return {
    tagName: target.tagName.toLowerCase(),
    role,
    id: "id" in target && typeof target.id === "string" ? target.id || undefined : undefined,
    name: target.getAttribute("name") ?? undefined,
    testId: target.getAttribute("data-testid") ?? undefined,
    action,
    text: cleanText(target.textContent, 140),
    href: target instanceof HTMLAnchorElement ? target.href : target.getAttribute("href") ?? undefined,
  };
}

function buildMouseRecord(event: MouseEvent): MouseInteractionRecord | null {
  const rawTarget =
    event.target instanceof Element
      ? event.target
      : (event.composedPath().find((n) => n instanceof Element) as Element | undefined);
  const node = rawTarget ?? null;
  if (!node) return null;
  const state = useDashboardStore.getState();
  const patient = state.patients.find((p) => p.id === state.selectedPatientId);
  const homework = focusedHomeworkForState(state);
  const phase = state.phase ?? "none";
  return {
    kind: "mouse_click",
    ts: new Date().toISOString(),
    sessionId: getSessionId(),
    page: `${state.mainTab}${state.phase ? `:${state.phase}` : ""}`,
    routePath: window.location.pathname,
    mainTab: state.mainTab,
    phase,
    uiDensity: state.uiDensity,
    prototypeFunction: inferPrototypeFunction(state.phase, state.mainTab),
    iterateEditTarget: state.iterateEditTarget,
    iterateMode: state.iterateMode,
    composerDraftActive: state.composerDraftActive,
    cardExpandedTaskId: state.cardExpandedTaskId,
    patient: {
      id: patient?.id,
      name: patient?.name,
    },
    homework: {
      id: homework?.id,
      title: homework?.title,
      version: homework?.version,
      iterationType: homework?.iterationType,
    },
    target: resolveClickTarget(node),
    pointer: {
      x: event.clientX,
      y: event.clientY,
      button: event.button,
      altKey: event.altKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
    },
  };
}

function getSessionId(): string {
  const w = window as Window & { __cwSessionId?: string };
  if (w.__cwSessionId) return w.__cwSessionId;
  w.__cwSessionId = createSessionId();
  return w.__cwSessionId;
}

function createSessionId(): string {
  return `cw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function resetSessionOnLoad() {
  // Fresh mouse interaction session every time the app loads.
  clearMouseInteractionLogs();
  clearUserActionLogs();
  const existing = safeReadArchive();
  const keepOnlyNonMouse = existing.filter((r) => r.kind !== "mouse_click");
  safeWriteArchive(keepOnlyNonMouse);
  const w = window as Window & { __cwSessionId?: string };
  w.__cwSessionId = createSessionId();
}

function flushClickQueue() {
  const queue = clickQueue;
  clickQueue = [];
  clickFlushTimer = null;
  for (const record of queue) {
    persistRecord(record);
  }
}

function enqueueMouseRecord(record: MouseInteractionRecord) {
  clickQueue.push(record);
  appendMouseInteractionLog(record);
  if (clickFlushTimer != null) return;
  clickFlushTimer = window.setTimeout(flushClickQueue, CLICK_FLUSH_DEBOUNCE_MS);
}

function appendSnapshotIfChanged() {
  const snapshot = createSnapshot();
  const sig = snapshotSignature(snapshot);
  if (sig === lastSnapshotSig) return;
  lastSnapshotSig = sig;
  persistRecord({
    kind: "snapshot",
    ts: new Date().toISOString(),
    sessionId: getSessionId(),
    snapshot,
  });
}

export function startStudyArchiver() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  resetSessionOnLoad();

  appendSnapshotIfChanged();
  const unsubscribe = useDashboardStore.subscribe(() => {
    appendSnapshotIfChanged();
  });

  const onClick = (event: MouseEvent) => {
    const record = buildMouseRecord(event);
    if (!record) return;
    enqueueMouseRecord(record);
  };

  const onBeforeUnload = () => {
    appendSnapshotIfChanged();
    if (clickFlushTimer != null) {
      clearTimeout(clickFlushTimer);
      flushClickQueue();
    }
  };

  window.addEventListener("click", onClick, true);
  window.addEventListener("beforeunload", onBeforeUnload);

  // Expose cleanup for tests/manual teardown.
  const w = window as Window & { __cwStopStudyArchiver?: () => void };
  w.__cwStopStudyArchiver = () => {
    unsubscribe();
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("beforeunload", onBeforeUnload);
    if (clickFlushTimer != null) {
      clearTimeout(clickFlushTimer);
      clickFlushTimer = null;
    }
    clickQueue = [];
    initialized = false;
  };
}
