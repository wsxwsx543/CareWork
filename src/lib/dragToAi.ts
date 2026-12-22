import type { DragEvent as ReactDragEvent } from "react";

export const CW_DRAG_MIME = "application/x-cw-drop";

export type CwDropKind =
  | "task"
  | "section"
  | "packet"
  | "section_note"
  | "clinician_note"
  | "iteration_note"
  | "packet_summary"
  | "patient_response"
  | "outcome"
  | "patient";

export interface CwDropPayload {
  kind: CwDropKind;
  id: string;
  label: string;
  refTag?: string;
  excerpt?: string;
}

const EXCERPT_LIMIT = 280;

function clip(text: string | undefined | null): string | undefined {
  if (!text) return undefined;
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return undefined;
  if (cleaned.length <= EXCERPT_LIMIT) return cleaned;
  return `${cleaned.slice(0, EXCERPT_LIMIT - 1)}…`;
}

export function makePayload(payload: CwDropPayload): CwDropPayload {
  return { ...payload, excerpt: clip(payload.excerpt) };
}

export function aiContextKey(payload: CwDropPayload): string {
  return `${payload.kind}:${payload.id}:${payload.refTag ?? ""}`;
}

export interface DragSourceProps {
  draggable: true;
  onDragStart: (e: ReactDragEvent<HTMLElement>) => void;
}

/** Marks an element as draggable so the user can drop it onto the AI Copilot drawer. */
export function useDragSource(payload: CwDropPayload | null | false): DragSourceProps | Record<string, never> {
  if (!payload) return {};
  return {
    draggable: true,
    onDragStart: (e: ReactDragEvent<HTMLElement>) => {
      const finalized = makePayload(payload);
      try {
        e.dataTransfer.setData(CW_DRAG_MIME, JSON.stringify(finalized));
      } catch {
        // ignore — browser may strip custom MIME in legacy modes
      }
      e.dataTransfer.setData("text/plain", finalized.label);
      e.dataTransfer.effectAllowed = "copy";
    },
  };
}

export function readDropPayload(e: ReactDragEvent<HTMLElement>): CwDropPayload | null {
  const raw = e.dataTransfer.getData(CW_DRAG_MIME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as CwDropPayload;
    if (!parsed || typeof parsed !== "object" || !parsed.kind || !parsed.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hasDropPayload(e: ReactDragEvent<HTMLElement>): boolean {
  const types = Array.from(e.dataTransfer.types || []);
  return types.includes(CW_DRAG_MIME);
}

export function dropKindLabel(kind: CwDropKind): string {
  switch (kind) {
    case "task": return "Task";
    case "section": return "Section";
    case "packet": return "Homework";
    case "packet_summary": return "Homework summary";
    case "section_note": return "Section note";
    case "clinician_note": return "Clinician note";
    case "iteration_note": return "Iteration note";
    case "patient_response": return "Patient response";
    case "outcome": return "Outcome";
    case "patient": return "Patient";
  }
}

export function canSuggestChanges(kind: CwDropKind): boolean {
  return kind === "task" || kind === "section" || kind === "packet";
}
