import type { AiAction } from "@/lib/aiActions";
import type { CwDropKind } from "@/lib/dragToAi";

export type HomeworkStatus = "draft" | "active" | "in_review" | "completed";

export type TaskCategory =
  | "medication"
  | "lab"
  | "imaging"
  | "exercise"
  | "lifestyle"
  | "self_report"
  | "education"
  | "follow_up";

export type TaskStatus = "pending" | "in_progress" | "done" | "skipped";
export type TaskLoggingFormat =
  | "numeric"
  | "likert"
  | "checkbox"
  | "note";

export type IterationType = "initial" | "refine" | "pivot" | "revert";

/**
 * One dated entry the patient logged between visits. Different homework
 * tasks expect different kinds of entries:
 *   - `check`   — daily adherence yes/no (e.g. medication taken, walk done)
 *   - `scale`   — bounded numeric self-rating (e.g. tremor 0–2, headache 0–10)
 *   - `value`   — labeled measurement (e.g. blood pressure "138/86", steps 4200)
 *   - `note`    — free-form note (e.g. "had an aura at 10 AM")
 */
export type PatientLogKind = "check" | "scale" | "value" | "note";

export interface PatientLogEntry {
  /** ISO yyyy-mm-dd the patient logged this. */
  at: string;
  kind: PatientLogKind;
  /** For `check`: true = done, false = missed. */
  done?: boolean;
  /** For `scale` / `value` numeric entries. */
  value?: number;
  /** Optional ceiling for `scale` entries (defaults to 10). */
  max?: number;
  /** Free-text label for `value` entries (e.g. "BP", "Steps"). */
  label?: string;
  /** Optional display string for `value` entries when not purely numeric
   *  (e.g. "138/86" for blood pressure). Takes precedence over `value`. */
  display?: string;
  /** Optional patient note attached to the entry. */
  note?: string;
}

export interface HomeworkTask {
  id: string;
  title: string;
  category: TaskCategory;
  /** Requested completion cadence, e.g. "daily", "weekly", "daily after breakfast". */
  frequency?: string;
  /** Optional learning material for education/learn tasks. */
  learningMaterial?: string;
  detail?: string;
  /** Patient-facing rationale: why this task matters for the patient.
   *  Shown alongside the task so the patient understands the "why". */
  explanation?: string;
  /** Expected patient logging shape for this task (used by review + synthesis). */
  expectedLogFormat?: TaskLoggingFormat;
  status: TaskStatus;
  outcome?: string;
  /** Free-text patient response (legacy / one-shot tasks). */
  patientResponse?: string;
  /** Dated activity log the patient submitted while working on this task. */
  log?: PatientLogEntry[];
}

export interface HomeworkComment {
  id: string;
  author: "clinician" | "patient" | "caregiver";
  text: string;
  at: string;
}

export interface HomeworkLink {
  id: string;
  label: string;
  href: string;
}

export type SectionVerdictStatus = "strong" | "mixed" | "concern";

export interface PersistedSectionVerdict {
  status?: SectionVerdictStatus;
  text: string;
  acceptedAt: string;
  /** "ai" = persisted verbatim from the AI brief draft; "clinician" = edited or
   *  explicitly accepted by the clinician. */
  source: "ai" | "clinician";
}

export interface PersistedEvaluationDiscussionTopic {
  text: string;
  refTag?: string;
}

export interface PersistedEvaluationSummary {
  headline?: string;
  discussionTopics?: PersistedEvaluationDiscussionTopic[];
  reviewedAt: string;
}

export interface Homework {
  id: string;
  patientId: string;
  title: string;
  summary: string;
  status: HomeworkStatus;
  version: number;
  iterationType: IterationType;
  parentId?: string;
  revertedFromId?: string;
  iterationNote?: string;
  clinicianNote?: string;
  sectionNotes?: Partial<Record<TaskCategory, string>>;
  createdAt: string;
  dueAt: string;
  issuedBy?: string;
  reviewedAt?: string;
  tasks: HomeworkTask[];
  comments: HomeworkComment[];
  links: HomeworkLink[];
  clinicalReasoning?: string;
  /** Section verdicts captured during Evaluate. Persisted so Iterate (and
   *  later viewers of the archived packet) can see what the clinician saw. */
  sectionVerdicts?: Partial<Record<TaskCategory, PersistedSectionVerdict>>;
  /** Evaluation headline + discussion topics persisted at the moment the
   *  clinician moved from Evaluate -> Iterate. */
  evaluationSummary?: PersistedEvaluationSummary;
}

export interface PatientCondition {
  name: string;
  diagnosedAt: string;
  severity?: "mild" | "moderate" | "severe";
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  pronouns: string;
  primaryCondition: string;
  conditions: PatientCondition[];
  lastVisit: string;
  nextVisit: string;
  avatarColor: string;
  initials: string;
  ehrSummary: string;
  recentLabs: { label: string; value: string; at: string }[];
  medications: { name: string; dose: string; schedule: string }[];
}

export type Phase = "create" | "evaluate" | "iterate";
export type MainTab = "current" | "history";
/** Standard = full layout; concise = progressive disclosure, tighter chrome;
 *  card = flat task-card grid with modal-based editing. */
export type UiDensity = "standard" | "concise" | "card";

export interface ChatMessageAttachment {
  kind: CwDropKind;
  label: string;
  refTag?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  at: string;
  pending?: boolean;
  /** True while the model is still streaming deltas into this message. */
  streaming?: boolean;
  error?: boolean;
  /** Up to 3 follow-up question chips suggested after the assistant's reply. */
  followUps?: string[];
  proposal?: Proposal;
  /** Fine-grained homework edits parsed from a carework-actions block. */
  actions?: AiAction[];
  /** Page components attached when this user message was sent. */
  attachments?: ChatMessageAttachment[];
}

export interface ContextChip {
  id: "patient" | "homework" | "ehr" | "labs" | "meds";
  label: string;
  enabled: boolean;
}

export type RefTarget = { kind: "task" | "section"; id: string };

export type ProposalKind = "create" | "refine" | "pivot" | "revert";

export interface ProposalTask {
  title: string;
  category: TaskCategory;
  /** Requested completion cadence suggested by AI. */
  frequency?: string;
  /** Optional learning material for education/learn tasks. */
  learningMaterial?: string;
  detail?: string;
  /** Patient-facing rationale for this task. */
  explanation?: string;
  expectedLogFormat?: TaskLoggingFormat;
}

export interface Proposal {
  kind: ProposalKind;
  title: string;
  summary: string;
  clinicianNote?: string;
  dueAt: string;
  iterationNote?: string;
  revertToVersion?: number;
  tasks: ProposalTask[];
}

export interface CreateDraftSeed {
  title: string;
  summary: string;
  clinicianNote?: string;
  dueAt: string;
  tasks: ProposalTask[];
}

export interface IterateDraftSeed {
  mode: "refine" | "pivot" | "revert";
  composer: CreateDraftSeed;
  iterationNote?: string;
  revertSourceId?: string;
  /** Where the seed came from — used to show provenance hints in IteratePanel. */
  source?: "handoff" | "proposal";
}
