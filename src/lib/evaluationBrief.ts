import { buildSystemPrompt, streamChat } from "@/lib/ai";
import { categoryMeta, sectionOrder } from "@/lib/categories";
import { formatRefIndex, taskRefId } from "@/lib/refs";
import type { Homework, Patient, TaskCategory } from "@/types";

/* -------------------------------------------------------------------------- */
/* Public contracts                                                           */
/* -------------------------------------------------------------------------- */

export type SectionStatus = "strong" | "mixed" | "concern";

export interface SectionVerdict {
  category: TaskCategory;
  status: SectionStatus;
  verdict: string;
  confidenceNote?: string;
}

export interface DiscussionTopic {
  text: string;
  refTag?: string;
}

export interface TaskOutcomeDraft {
  taskId: string;
  outcome: string;
  rationale?: string;
}

export interface EvaluationBrief {
  headline: string;
  sections: SectionVerdict[];
  discussionTopics: DiscussionTopic[];
  taskOutcomeDrafts: TaskOutcomeDraft[];
  /** ISO timestamp of when this brief was issued. */
  issuedAt: string;
}

export interface OutcomeAuditFlag {
  taskId: string;
  reason: string;
}

export interface OutcomeAudit {
  flags: OutcomeAuditFlag[];
  issuedAt: string;
}

export type CarryForwardVerb = "keep" | "adjust" | "drop";

export interface CarryForwardItem {
  taskId: string;
  verb: CarryForwardVerb;
  note?: string;
}

export interface VisitHandoff {
  talkingPoints: string[];
  patientRecap: string;
  carryForward: CarryForwardItem[];
  issuedAt: string;
}

/* -------------------------------------------------------------------------- */
/* JSON extraction                                                            */
/* -------------------------------------------------------------------------- */

const FENCE_RE = /```(?:json)?\s*([\s\S]*?)```/i;

/** Pull the first JSON object out of a model response. Tolerates whether the
 *  model wraps it in a fenced code block or not. */
function extractJsonBlock(raw: string): unknown | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const fenced = trimmed.match(FENCE_RE);
  const body = fenced ? fenced[1].trim() : trimmed;
  // Find first '{' and matching closing '}'
  const start = body.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < body.length; i++) {
    const ch = body[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const json = body.slice(start, i + 1);
        try {
          return JSON.parse(json);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

/* -------------------------------------------------------------------------- */
/* Prompt builders                                                            */
/* -------------------------------------------------------------------------- */

function packetContext(homework: Homework, patient: Patient | undefined): string {
  return buildSystemPrompt({
    chips: [
      { id: "patient", label: "Patient", enabled: true },
      { id: "homework", label: "Homework", enabled: true },
      { id: "ehr", label: "EHR", enabled: false },
      { id: "labs", label: "Labs", enabled: false },
      { id: "meds", label: "Meds", enabled: false },
    ],
    patient,
    homework,
    phase: "evaluate",
  });
}

function validCategoriesLine(homework: Homework): string {
  const cats = Array.from(new Set(homework.tasks.map((t) => t.category)))
    .sort((a, b) => sectionOrder.indexOf(a) - sectionOrder.indexOf(b));
  return `Valid section ids for this homework: ${cats.join(", ")}.`;
}

function taskIdsLine(homework: Homework): string {
  const lines = homework.tasks.map((t) => {
    const ref = taskRefId(homework, t);
    return `  ${t.id}  ${ref}  [${categoryMeta(t.category).label}]  ${t.title}`;
  });
  return [
    "Task id map (use the FIRST column as taskId in JSON output):",
    ...lines,
  ].join("\n");
}

function briefContract(): string {
  return `Return EXACTLY one JSON object (no prose, no markdown commentary). Schema:
{
  "headline": "<=80-char headline summarizing completion quality + clinical signal",
  "sections": [
    {
      "category": "<one of the valid section ids>",
      "status": "strong" | "mixed" | "concern",
      "verdict": "1-2 sentence clinician-facing take",
      "confidenceNote": "optional, e.g. 'based on 48/56 days of adherence'"
    }
  ],
  "discussionTopics": [
    { "text": "<=18 word discussion prompt", "refTag": "[[t:Txx]] or [[s:category]] (optional)" }
  ],
  "taskOutcomeDrafts": [
    {
      "taskId": "<exact task id from the map>",
      "outcome": "<=22 word clinician outcome",
      "rationale": "optional, 1 short clause"
    }
  ]
}

Rules:
- Use cautious 'suggests' / 'appears' wording; defer final decisions to the clinician.
- Include a section entry for every section that has tasks.
- Include taskOutcomeDrafts ONLY for tasks that have patient activity (response or log) but no outcome captured yet.
- The brief MUST cover:
  1) how well the homework was completed (completion/adherence quality),
  2) potential clinical insights from the submitted task data,
  3) symptom-aware reasoning tied to the patient's symptom context.
- Use the patient log digest in the context (adherence %, ratings, readings) to ground every claim.
- Explicitly connect observed trends to symptom burden/trajectory when symptom signal exists.
- If symptom signal is limited, say "no clear symptom signal yet" instead of inferring.
- Reference tasks/sections inline with [[t:Txx]] and [[s:category]] tags where helpful.
- Do NOT invent tasks, labs, or doses. If unsure, write "no signal yet".`;
}

function auditContract(): string {
  return `Return EXACTLY one JSON object (no prose, no markdown commentary). Schema:
{
  "flags": [
    {
      "taskId": "<exact task id from the map>",
      "reason": "<=22 word reason the captured outcome appears to conflict with the patient log"
    }
  ]
}

Rules:
- Only flag tasks where the captured clinician outcome contradicts, downplays, or overstates the patient log signal.
- Be specific: cite the number (e.g. '8 missed doses', 'tremor climbed 1->2').
- If nothing is concerning, return { "flags": [] }.
- Do NOT comment on tasks without a captured outcome.`;
}

function handoffContract(): string {
  return `Return EXACTLY one JSON object (no prose, no markdown commentary). Schema:
{
  "talkingPoints": [
    "3 to 5 short bullets, each <=20 words, ref-tagged with [[t:Txx]] or [[s:category]] when useful"
  ],
  "patientRecap": "2-3 plain-English sentences the clinician could read to the patient (no clinical jargon, no doses unless already in the patient's regimen)",
  "carryForward": [
    {
      "taskId": "<exact task id from the map>",
      "verb": "keep" | "adjust" | "drop",
      "note": "optional, 1 short clause explaining why"
    }
  ]
}

Rules:
- Include carryForward entries for every existing task in the homework.
- "keep" = continue as-is into the next homework; "adjust" = continue but change something (dose, frequency); "drop" = stop in the next homework.
- Use the captured outcomes plus the log digest to decide.`;
}

/* -------------------------------------------------------------------------- */
/* Request runner                                                             */
/* -------------------------------------------------------------------------- */

interface RunOptions {
  signal?: AbortSignal;
  onProgress?: (text: string) => void;
}

async function runJsonCall(
  systemPrompt: string,
  userMessage: string,
  opts: RunOptions = {},
): Promise<{ raw: string; parsed: unknown | null; error?: string }> {
  let acc = "";
  let errMsg: string | undefined;
  await streamChat(
    {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
    },
    {
      signal: opts.signal,
      onDelta: (d) => {
        acc += d;
        opts.onProgress?.(acc);
      },
      onDone: () => {},
      onError: (msg) => {
        errMsg = msg;
      },
    },
  );
  if (errMsg) {
    return { raw: acc, parsed: null, error: errMsg };
  }
  return { raw: acc, parsed: extractJsonBlock(acc) };
}

/* -------------------------------------------------------------------------- */
/* Parsers                                                                    */
/* -------------------------------------------------------------------------- */

function parseBrief(
  raw: unknown,
  homework: Homework,
): EvaluationBrief | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const validCats = new Set<TaskCategory>(homework.tasks.map((t) => t.category));
  const taskIds = new Set(homework.tasks.map((t) => t.id));

  const sections: SectionVerdict[] = [];
  for (const s of asArray<Record<string, unknown>>(obj.sections)) {
    const cat = asString(s.category) as TaskCategory;
    if (!validCats.has(cat)) continue;
    const status = asString(s.status) as SectionStatus;
    if (!["strong", "mixed", "concern"].includes(status)) continue;
    const verdict: SectionVerdict = {
      category: cat,
      status,
      verdict: asString(s.verdict).slice(0, 240),
    };
    const conf = s.confidenceNote ? asString(s.confidenceNote) : "";
    if (conf) verdict.confidenceNote = conf;
    sections.push(verdict);
  }

  const discussionTopics: DiscussionTopic[] = [];
  for (const d of asArray<Record<string, unknown>>(obj.discussionTopics)) {
    const text = asString(d.text).trim();
    if (!text) continue;
    const refTag = d.refTag ? asString(d.refTag).trim() : "";
    const topic: DiscussionTopic = { text: text.slice(0, 180) };
    if (refTag) topic.refTag = refTag;
    discussionTopics.push(topic);
    if (discussionTopics.length >= 5) break;
  }

  const taskOutcomeDrafts: TaskOutcomeDraft[] = [];
  for (const t of asArray<Record<string, unknown>>(obj.taskOutcomeDrafts)) {
    const taskId = asString(t.taskId);
    if (!taskIds.has(taskId)) continue;
    const outcome = asString(t.outcome).trim();
    if (!outcome) continue;
    const draft: TaskOutcomeDraft = {
      taskId,
      outcome: outcome.slice(0, 280),
    };
    const rationale = t.rationale ? asString(t.rationale).slice(0, 200) : "";
    if (rationale) draft.rationale = rationale;
    taskOutcomeDrafts.push(draft);
  }

  return {
    headline: asString(obj.headline).slice(0, 160),
    sections,
    discussionTopics,
    taskOutcomeDrafts,
    issuedAt: new Date().toISOString(),
  };
}

function parseAudit(
  raw: unknown,
  homework: Homework,
): OutcomeAudit | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const taskIds = new Set(homework.tasks.map((t) => t.id));
  const flags: OutcomeAuditFlag[] = [];
  for (const f of asArray<Record<string, unknown>>(obj.flags)) {
    const taskId = asString(f.taskId);
    if (!taskIds.has(taskId)) continue;
    const reason = asString(f.reason).trim();
    if (!reason) continue;
    flags.push({ taskId, reason: reason.slice(0, 240) });
  }
  return { flags, issuedAt: new Date().toISOString() };
}

function parseHandoff(
  raw: unknown,
  homework: Homework,
): VisitHandoff | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const taskIds = new Set(homework.tasks.map((t) => t.id));
  const talkingPoints = asArray<unknown>(obj.talkingPoints)
    .map((p) => asString(p).trim())
    .filter((s) => s.length > 0)
    .slice(0, 6);
  const patientRecap = asString(obj.patientRecap).trim().slice(0, 600);
  const carryForward: CarryForwardItem[] = [];
  for (const c of asArray<Record<string, unknown>>(obj.carryForward)) {
    const taskId = asString(c.taskId);
    if (!taskIds.has(taskId)) continue;
    const verb = asString(c.verb) as CarryForwardVerb;
    if (!["keep", "adjust", "drop"].includes(verb)) continue;
    const item: CarryForwardItem = { taskId, verb };
    const note = c.note ? asString(c.note).slice(0, 200) : "";
    if (note) item.note = note;
    carryForward.push(item);
  }
  return {
    talkingPoints,
    patientRecap,
    carryForward,
    issuedAt: new Date().toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/* Public request helpers                                                     */
/* -------------------------------------------------------------------------- */

export interface BriefResult {
  brief: EvaluationBrief | null;
  raw: string;
  error?: string;
}

export async function requestEvaluationBrief(
  homework: Homework,
  patient: Patient | undefined,
  opts: RunOptions = {},
): Promise<BriefResult> {
  const system = [
    packetContext(homework, patient),
    "",
    "--- EVALUATION BRIEF TASK ---",
    "The clinician just entered Evaluate. Produce a first-pass evaluation brief so they can do a top-down read before drilling into each task.",
    validCategoriesLine(homework),
    taskIdsLine(homework),
    "",
    formatRefIndex(homework),
    "",
    briefContract(),
  ].join("\n");
  const userMessage =
    "Generate the evaluation brief JSON for this homework. Include completion quality, potential clinical insights, and symptom-aware reasoning grounded in patient activity logs and symptom context.";
  const { raw, parsed, error } = await runJsonCall(system, userMessage, opts);
  return {
    brief: parsed ? parseBrief(parsed, homework) : null,
    raw,
    error,
  };
}

export interface AuditResult {
  audit: OutcomeAudit | null;
  raw: string;
  error?: string;
}

export async function requestOutcomeAudit(
  homework: Homework,
  patient: Patient | undefined,
  opts: RunOptions = {},
): Promise<AuditResult> {
  const system = [
    packetContext(homework, patient),
    "",
    "--- OUTCOME AUDIT TASK ---",
    "The clinician has captured most outcomes. Cross-check each captured outcome against the patient log and flag mismatches.",
    taskIdsLine(homework),
    "",
    auditContract(),
  ].join("\n");
  const userMessage =
    "Audit the captured clinician outcomes against the patient activity logs. Return JSON.";
  const { raw, parsed, error } = await runJsonCall(system, userMessage, opts);
  return {
    audit: parsed ? parseAudit(parsed, homework) : null,
    raw,
    error,
  };
}

export interface HandoffResult {
  handoff: VisitHandoff | null;
  raw: string;
  error?: string;
}

export async function requestVisitHandoff(
  homework: Homework,
  patient: Patient | undefined,
  opts: RunOptions = {},
): Promise<HandoffResult> {
  const system = [
    packetContext(homework, patient),
    "",
    "--- VISIT HANDOFF TASK ---",
    "The clinician finished the evaluation. Produce the artifacts they will use during the upcoming visit and to seed the next homework iteration.",
    taskIdsLine(homework),
    "",
    formatRefIndex(homework),
    "",
    handoffContract(),
  ].join("\n");
  const userMessage =
    "Generate the visit handoff JSON for this homework: talking points, patient recap, and carry-forward set.";
  const { raw, parsed, error } = await runJsonCall(system, userMessage, opts);
  return {
    handoff: parsed ? parseHandoff(parsed, homework) : null,
    raw,
    error,
  };
}
