import type { ComposerValue } from "@/components/homework/HomeworkComposer";
import type { IterateEditTarget } from "@/lib/draftSession";
import { ACTIONS_CONTRACT, formatDraftRefIndex } from "@/lib/aiActions";
import { formatRefIndex } from "@/lib/refs";
import { PROPOSAL_CONTRACT } from "@/lib/proposals";
import { extractProposal } from "@/lib/proposals";
import type { CwDropPayload } from "@/lib/dragToAi";
import { dropKindLabel } from "@/lib/dragToAi";
import type { ChatMessage, ContextChip, Homework, Patient, Proposal } from "@/types";

interface BuildContextOptions {
  chips: ContextChip[];
  patient: Patient | undefined;
  homework: Homework | undefined;
  phase: "create" | "evaluate" | "iterate" | null;
  dropFocus?: CwDropPayload | null;
  contextItems?: CwDropPayload[];
  /** In-progress composer draft (create / iterate) visible on screen. */
  draftComposer?: ComposerValue | null;
  iterateEditTarget?: IterateEditTarget | null;
}

const phaseInstructions: Record<
  "create" | "evaluate" | "iterate" | "view",
  string
> = {
  view:
    "The clinician is VIEWING the current homework. No specific phase is active — answer questions, summarize, and explain what is on screen. Do not propose changes unless the clinician asks.",
  create:
    "The clinician is COMPOSING a new homework PACKET for the patient to do between visits. Recommend sections (categories) and concrete tasks within them. Categories to use: medication, lab, imaging, exercise, lifestyle, self_report, education, follow_up. Return suggestions grouped by category, with one short rationale line each. Use cautious 'consider' or 'suggest' phrasing.",
  evaluate:
    "The clinician is EVALUATING the patient's returning homework. Summarize how each section went using the patient responses and clinician outcomes captured on the tasks. Flag any task with missing or concerning outcomes. Keep the summary short enough to read in 30 seconds.",
  iterate:
    "The clinician is ITERATING the homework into a next version. They may REFINE (keep most tasks, edit some), PIVOT (try a new direction), or REVERT (re-use an earlier homework). Recommend the most appropriate iteration type based on outcomes, then propose a concise change set (keep / drop / add / titrate).",
};

const FORMATTING_GUIDE = `Format every reply as compact GitHub-flavored markdown.
- Use short sentences. Lead with the answer.
- Use **bold** sparingly for clinically important terms.
- Use bullet lists for parallel items; use numbered lists for ordered steps.
- Use a small ## heading per section only when the answer has 2+ sections.
- Code/snippet content goes in fenced code blocks.
- Never invent labs, doses, or outcomes that aren't in the provided context. If unsure, say so.

When referring to a specific task or section in the current homework, use [[t:Txx]] or [[s:category_id]] tags (see Reference index).`;

export function buildSystemPrompt(opts: BuildContextOptions): string {
  const lines: string[] = [
    "You are CareWork, a clinical workflow copilot for clinicians managing chronic care between visits via the concept of a homework PACKET — a small bundle of tasks across multiple aspects (medications, labs, lifestyle, self-report, education) that the patient works on between sessions.",
    "You are not a diagnostic tool. Use cautious, suggest-only language. Defer final decisions to the clinician.",
    phaseInstructions[opts.phase ?? "view"],
    FORMATTING_GUIDE,
    PROPOSAL_CONTRACT,
    ACTIONS_CONTRACT,
    "You can read everything visible on the clinician's current page (patient, homework, phase). Explain it clearly when asked.",
  ];

  const enabled = new Set(opts.chips.filter((c) => c.enabled).map((c) => c.id));

  if (opts.patient && enabled.has("patient")) {
    lines.push(
      `\n--- PATIENT SUMMARY ---\n${opts.patient.name}, ${opts.patient.age} (${opts.patient.pronouns}). Primary condition: ${opts.patient.primaryCondition}. Last visit ${opts.patient.lastVisit}; next visit ${opts.patient.nextVisit}.`,
    );
  }
  if (opts.patient && enabled.has("ehr")) {
    lines.push(`\n--- EHR EXCERPT ---\n${opts.patient.ehrSummary}`);
  }
  if (opts.patient && enabled.has("labs")) {
    const labs = opts.patient.recentLabs
      .map((l) => `${l.label}: ${l.value} (${l.at})`)
      .join("; ");
    lines.push(`\n--- RECENT LABS ---\n${labs}`);
  }
  if (opts.patient && enabled.has("meds")) {
    const meds = opts.patient.medications
      .map((m) => `${m.name} ${m.dose} ${m.schedule}`)
      .join("; ");
    lines.push(`\n--- CURRENT MEDICATIONS ---\n${meds}`);
  }
  if (opts.homework && enabled.has("homework")) {
    const hw = opts.homework;
    const sectionGroups = new Map<string, string[]>();
    for (const t of hw.tasks) {
      const arr = sectionGroups.get(t.category) ?? [];
      const parts = [`[${t.status}] ${t.title}`];
      if (t.frequency) parts.push(`(frequency: ${t.frequency})`);
      if (t.learningMaterial) parts.push(`(learning material: ${t.learningMaterial})`);
      if (t.detail) parts.push(`(${t.detail})`);
      if (t.patientResponse) parts.push(`— patient: "${t.patientResponse}"`);
      if (t.log && t.log.length > 0) {
        const kinds = new Set(t.log.map((e) => e.kind));
        if (kinds.has("check")) {
          const done = t.log.filter((e) => e.done === true).length;
          parts.push(`— adherence: ${done}/${t.log.length} days`);
        } else if (kinds.has("scale")) {
          const vals = t.log
            .map((e) => e.value)
            .filter((v): v is number => typeof v === "number");
          if (vals.length > 0) {
            const avg = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
            parts.push(
              `— ratings: n=${vals.length}, avg=${avg}, ${vals[0]}→${vals[vals.length - 1]}`,
            );
          }
        } else if (kinds.has("value")) {
          const last = t.log[t.log.length - 1];
          parts.push(
            `— last reading: ${last?.display ?? last?.value ?? "—"}${
              last?.label ? ` ${last.label}` : ""
            } (n=${t.log.length})`,
          );
        } else {
          parts.push(`— log: ${t.log.length} entries`);
        }
      }
      if (t.outcome) parts.push(`— outcome: "${t.outcome}"`);
      arr.push(parts.join(" "));
      sectionGroups.set(t.category, arr);
    }
    const sectionLines: string[] = [];
    for (const [cat, tasks] of sectionGroups) {
      const note = hw.sectionNotes?.[cat as keyof typeof hw.sectionNotes];
      sectionLines.push(`# ${cat}${note ? ` — note: ${note}` : ""}`);
      for (const t of tasks) sectionLines.push(`  - ${t}`);
    }
    lines.push(
      [
        `\n--- CURRENT HOMEWORK PACKET (v${hw.version}, ${hw.iterationType}, status=${hw.status}) ---`,
        `Title: ${hw.title}`,
        `Summary: ${hw.summary}`,
        hw.clinicianNote ? `Clinician note: ${hw.clinicianNote}` : "",
        hw.iterationNote ? `Iteration note: ${hw.iterationNote}` : "",
        `Issued: ${hw.createdAt}; due by next visit: ${hw.dueAt}`,
        "Sections and tasks:",
        ...sectionLines,
      ]
        .filter(Boolean)
        .join("\n"),
    );
    lines.push("\n" + formatRefIndex(hw));
  }

  if (
    opts.phase === "iterate" &&
    opts.iterateEditTarget === "reference" &&
    opts.homework
  ) {
    lines.push(
      [
        "\n--- ITERATE: EDITING CURRENT HOMEWORK ---",
        "The clinician is iterating but is focused on the CURRENT active homework (reference packet on screen), not the next-draft composer.",
        "For incremental edits to this homework, emit `carework-actions` with T01, T02… refs from the Reference index below — NOT D refs and NOT a `carework-proposal` block.",
        "Changes appear in a review card the clinician must confirm before they apply.",
      ].join("\n"),
    );
  }

  const draft = opts.draftComposer;
  if (draft && draft.tasks.length > 0) {
    const draftTaskLines = draft.tasks.map((t, i) => {
      const n = String(i + 1).padStart(2, "0");
      const parts = [
        `D${n}`,
        `[${t.category}]`,
        t.title || "(untitled)",
        t.frequency ? `freq: ${t.frequency}` : "",
        t.detail ? `detail: ${t.detail}` : "",
        t.explanation ? `why: ${t.explanation}` : "",
      ].filter(Boolean);
      return `  ${parts.join("  ")}`;
    });
    lines.push(
      [
        "\n--- DRAFT NEXT HOMEWORK ---",
        `Title: ${draft.title || "(untitled)"}`,
        draft.summary ? `Summary: ${draft.summary}` : "",
        draft.dueAt ? `Due: ${draft.dueAt}` : "",
        draft.clinicianNote ? `Clinician note: ${draft.clinicianNote}` : "",
        "The clinician is editing this in-progress draft in the composer (not yet assigned).",
        "RULE — while this DRAFT block is present, NEVER emit a `carework-proposal` block. The draft has already been opened in the composer; emit `carework-actions` to add/remove/edit individual draft tasks or update the packet header. Do not regenerate the whole packet.",
        "Your `carework-actions` are applied to this draft immediately (no review card). You can speak as if the edit will land instantly (e.g. 'Removing D03…'). After the clinician assigns the draft, future actions will appear in a review card the clinician must confirm.",
        "For carework-actions that change this draft, use ref D01, D02… from the index below — not T refs from the active homework.",
        ...draftTaskLines,
        "",
        formatDraftRefIndex(draft.tasks),
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }

  if (opts.dropFocus) {
    const f = opts.dropFocus;
    const focusLines = [
      `\n--- DROPPED FOCUS ---`,
      `Kind: ${dropKindLabel(f.kind)}`,
      `Item: ${f.label}`,
      f.refTag ? `Reference: ${f.refTag}` : "",
      f.excerpt ? `Excerpt: ${f.excerpt}` : "",
      "The clinician dragged this item onto the AI Copilot. Focus the answer specifically on this item; quote or reference its content where helpful.",
    ].filter(Boolean);
    lines.push(focusLines.join("\n"));
  }
  if (opts.contextItems && opts.contextItems.length > 0) {
    const attached = opts.contextItems.map((item, i) => {
      const ref = item.refTag ? ` · ${item.refTag}` : "";
      const excerpt = item.excerpt ? ` — ${item.excerpt}` : "";
      return `${i + 1}. [${dropKindLabel(item.kind)}${ref}] "${item.label}"${excerpt}`;
    });
    lines.push(
      [
        `\n--- ATTACHED CONTEXT (clinician-selected) ---`,
        ...attached,
        "The clinician attached these page components to their question. Prioritize them as the focus of your answer; quote or reference their content where helpful.",
      ].join("\n"),
    );
  }
  return lines.join("\n");
}

export function buildPageBriefPrompt(opts: BuildContextOptions): string {
  return [
    buildSystemPrompt(opts),
    "\nProduce 2–4 short markdown bullets (no greeting) describing what is on screen right now so a colleague can catch up in 10 seconds. Reference tasks/sections inline with [[t:Txx]] and [[s:category]] as usual. Do not include any fenced code blocks or proposal blocks in the brief.",
  ].join("\n");
}

export { extractProposal };
export type { Proposal };

export interface ApiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export function toApiMessages(
  systemPrompt: string,
  history: ChatMessage[],
  userMessage: string,
): ApiMessage[] {
  const trimmedHistory = history
    .filter((m) => !m.error && !m.pending)
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content } as ApiMessage));
  return [
    { role: "system", content: systemPrompt },
    ...trimmedHistory,
    { role: "user", content: userMessage },
  ];
}

interface StreamChatOptions {
  signal?: AbortSignal;
  onDelta: (delta: string) => void;
  onDone: (full: string) => void;
  onError: (message: string) => void;
}

/**
 * Stream a chat completion via SSE from /api/chat. Calls onDelta for every token,
 * then onDone with the accumulated text. Aborts cleanly via signal.
 */
export async function streamChat(
  body: { messages: ApiMessage[] },
  opts: StreamChatOptions,
): Promise<void> {
  let full = "";
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: opts.signal,
    });
    if (!res.ok || !res.body) {
      const detail = await res.text().catch(() => "");
      throw new Error(`AI request failed (${res.status}): ${detail || res.statusText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    // Read SSE frames separated by blank lines.
    // Frames: "data: {json}\n\n" ... "data: [DONE]\n\n"
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let sep: number;
      while ((sep = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, sep).trim();
        buffer = buffer.slice(sep + 2);
        if (!frame.startsWith("data:")) continue;
        const payload = frame.slice(5).trim();
        if (payload === "[DONE]") {
          opts.onDone(full);
          return;
        }
        let obj: { delta?: string; error?: string } | null = null;
        try {
          obj = JSON.parse(payload) as { delta?: string; error?: string };
        } catch {
          // Skip malformed frames silently.
          continue;
        }
        if (obj.error) {
          opts.onError(obj.error);
          return;
        }
        if (obj.delta) {
          full += obj.delta;
          opts.onDelta(obj.delta);
        }
      }
    }
    opts.onDone(full);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      opts.onDone(full);
      return;
    }
    opts.onError(err instanceof Error ? err.message : "Unknown error");
  }
}

export async function fetchFollowups(
  body: { messages: ApiMessage[]; context?: string },
  signal?: AbortSignal,
): Promise<string[]> {
  try {
    const res = await fetch("/api/followups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { followUps?: string[] };
    return Array.isArray(data.followUps) ? data.followUps.slice(0, 3) : [];
  } catch {
    return [];
  }
}
