const USER_ACTION_KEY = "carework.userActions.v1";
const MAX_USER_ACTIONS = 5000;

export interface UserActionContext {
  patientId?: string;
  patientName?: string;
  homeworkId?: string;
  homeworkTitle?: string;
  homeworkVersion?: number;
  phase?: string | null;
  mainTab?: string;
  uiDensity?: string;
  iterateEditTarget?: string | null;
  iterateMode?: string | null;
}

export interface UserActionRecord {
  ts: string;
  sessionId: string;
  type: string;
  detail: Record<string, unknown>;
  context: UserActionContext;
}

function getSessionId(): string {
  if (typeof window === "undefined") return "server";
  const w = window as Window & { __cwSessionId?: string };
  if (w.__cwSessionId) return w.__cwSessionId;
  w.__cwSessionId = `cw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return w.__cwSessionId;
}

function readLogs(): UserActionRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(USER_ACTION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UserActionRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLogs(logs: UserActionRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      USER_ACTION_KEY,
      JSON.stringify(logs.slice(-MAX_USER_ACTIONS)),
    );
  } catch {
    // Best-effort storage only.
  }
}

export function logUserAction(
  type: string,
  detail: Record<string, unknown> = {},
  context: UserActionContext = {},
) {
  const record: UserActionRecord = {
    ts: new Date().toISOString(),
    sessionId: getSessionId(),
    type,
    detail,
    context,
  };
  const logs = readLogs();
  logs.push(record);
  writeLogs(logs);
}

export function getUserActionLogs(): UserActionRecord[] {
  return readLogs();
}

export function clearUserActionLogs() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(USER_ACTION_KEY);
}

interface ActionContextState {
  selectedPatientId: string;
  patients: Array<{ id: string; name: string }>;
  selectedHomeworkId: string | null;
  homeworkById: Record<
    string,
    {
      id: string;
      title: string;
      version: number;
      status: string;
      patientId: string;
    }
  >;
  phase: string | null;
  mainTab: string;
  uiDensity: string;
  iterateEditTarget?: string | null;
  iterateMode?: string | null;
}

export function buildActionContext(state: ActionContextState): UserActionContext {
  const patient = state.patients.find((p) => p.id === state.selectedPatientId);
  let homework = state.selectedHomeworkId
    ? state.homeworkById[state.selectedHomeworkId]
    : undefined;
  if (!homework) {
    homework = Object.values(state.homeworkById).find(
      (h) => h.patientId === state.selectedPatientId && h.status === "active",
    );
  }
  return {
    patientId: patient?.id,
    patientName: patient?.name,
    homeworkId: homework?.id,
    homeworkTitle: homework?.title,
    homeworkVersion: homework?.version,
    phase: state.phase,
    mainTab: state.mainTab,
    uiDensity: state.uiDensity,
    iterateEditTarget: state.iterateEditTarget ?? null,
    iterateMode: state.iterateMode ?? null,
  };
}
