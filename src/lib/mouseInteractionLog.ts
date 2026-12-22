const MOUSE_LOG_KEY = "carework.mouseInteractionLogs.v1";
const MAX_MOUSE_LOGS = 5000;

export interface MouseInteractionLogEntry {
  ts: string;
  sessionId: string;
  page: string;
  routePath: string;
  mainTab: string;
  phase: string;
  uiDensity: string;
  prototypeFunction: string;
  iterateEditTarget?: string | null;
  iterateMode?: string | null;
  composerDraftActive?: boolean;
  cardExpandedTaskId?: string | null;
  patient: {
    id?: string;
    name?: string;
  };
  homework: {
    id?: string;
    title?: string;
    version?: number;
    iterationType?: string;
  };
  target: {
    tagName: string;
    role?: string;
    id?: string;
    name?: string;
    testId?: string;
    action?: string;
    text?: string;
    href?: string;
  };
  pointer: {
    x: number;
    y: number;
    button: number;
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
  };
}

function readLogs(): MouseInteractionLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MOUSE_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MouseInteractionLogEntry[]) : [];
  } catch {
    return [];
  }
}

function writeLogs(logs: MouseInteractionLogEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MOUSE_LOG_KEY,
      JSON.stringify(logs.slice(-MAX_MOUSE_LOGS)),
    );
  } catch {
    // Best-effort storage only.
  }
}

export function appendMouseInteractionLog(entry: MouseInteractionLogEntry) {
  const logs = readLogs();
  logs.push(entry);
  writeLogs(logs);
}

export function getMouseInteractionLogs(): MouseInteractionLogEntry[] {
  return readLogs();
}

export function clearMouseInteractionLogs() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(MOUSE_LOG_KEY);
}
