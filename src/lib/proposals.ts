import type {
  Proposal,
  ProposalKind,
  TaskCategory,
  TaskLoggingFormat,
} from "@/types";

const PROPOSAL_KINDS = new Set<ProposalKind>([
  "create",
  "refine",
  "pivot",
  "revert",
]);

const CAREWORK_PROPOSAL_FENCE_RE =
  /```carework-proposal\s*([\s\S]*?)```/gi;
const GENERIC_FENCE_RE = /```(?:json)?\s*([\s\S]*?)```/gi;
const BARE_PROPOSAL_RE =
  /\{[\s\S]*?"kind"\s*:\s*"(?:create|refine|pivot|revert)"[\s\S]*?"tasks"\s*:\s*\[[\s\S]*?\]\s*\}/i;

function inferFallbackFrequency(title: string, detail?: string): string {
  const text = `${title} ${detail ?? ""}`.toLowerCase();
  if (/\b(3x\/day|three times daily|tid)\b/.test(text)) return "three times daily";
  if (/\b(2x\/day|twice daily|bid|twice)\b/.test(text)) return "twice daily";
  if (/\b(2x\/week|twice weekly|twice a week)\b/.test(text)) return "twice weekly";
  if (/\b(weekly|once a week|1x\/week)\b/.test(text)) return "weekly";
  if (/\b(once|one-time|one time)\b/.test(text)) return "once";
  return "daily";
}

function normalizeFrequency(
  raw: unknown,
  title: string,
  category: TaskCategory,
  detail?: string,
): string {
  const token = typeof raw === "string" ? raw.trim() : "";
  if (token) return token;
  if (category === "education") return "weekly";
  return inferFallbackFrequency(title, detail);
}

function normalizeLearningMaterial(
  raw: unknown,
  category: TaskCategory,
  title: string,
): string {
  const token = typeof raw === "string" ? raw.trim() : "";
  if (token) return token;
  if (category !== "education") return "Not applicable";
  const q = encodeURIComponent(`${title} patient education`);
  return `MedlinePlus resource search: https://medlineplus.gov/search/?query=${q}`;
}

function defaultDue(): string {
  const d = new Date();
  d.setDate(d.getDate() + 28);
  return d.toISOString().slice(0, 10);
}

function parseProposalPayload(raw: Record<string, unknown>): Proposal | null {
  const kind = raw.kind as ProposalKind;
  if (!PROPOSAL_KINDS.has(kind)) return null;
  const tasks = Array.isArray(raw.tasks)
    ? raw.tasks.map((t) => {
        const row = t as Record<string, unknown>;
        const fmtRaw = row.expectedLogFormat
          ? String(row.expectedLogFormat)
          : "";
        const expectedLogFormat: TaskLoggingFormat | undefined =
          fmtRaw === "numeric" ||
          fmtRaw === "likert" ||
          fmtRaw === "checkbox" ||
          fmtRaw === "note"
            ? fmtRaw
            : undefined;
        const title = String(row.title ?? "");
        const category = String(row.category ?? "self_report") as TaskCategory;
        const detail = row.detail ? String(row.detail) : undefined;
        return {
          title,
          category,
          frequency: normalizeFrequency(row.frequency, title, category, detail),
          learningMaterial: normalizeLearningMaterial(
            row.learningMaterial,
            category,
            title,
          ),
          detail,
          explanation: row.explanation
            ? String(row.explanation)
            : row.why
              ? String(row.why)
              : undefined,
          expectedLogFormat,
        };
      })
    : [];
  if (tasks.length === 0) return null;
  return {
    kind,
    title: String(raw.title ?? ""),
    summary: String(raw.summary ?? ""),
    clinicianNote: raw.clinicianNote ? String(raw.clinicianNote) : undefined,
    dueAt: String(raw.dueAt ?? defaultDue()),
    iterationNote: raw.iterationNote ? String(raw.iterationNote) : undefined,
    revertToVersion:
      typeof raw.revertToVersion === "number" ? raw.revertToVersion : undefined,
    tasks,
  };
}

function proposalFromJsonText(text: string): Proposal | null {
  try {
    const raw = JSON.parse(text.trim()) as Record<string, unknown>;
    return parseProposalPayload(raw);
  } catch {
    return null;
  }
}

function proposalFromFencedMatch(
  markdown: string,
  re: RegExp,
): Proposal | null {
  re.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(markdown)) !== null) {
    const proposal = proposalFromJsonText(match[1]);
    if (proposal) return proposal;
  }
  return null;
}

export function extractProposal(markdown: string): Proposal | null {
  const carework = proposalFromFencedMatch(
    markdown,
    new RegExp(CAREWORK_PROPOSAL_FENCE_RE.source, "gi"),
  );
  if (carework) return carework;

  const fenced = proposalFromFencedMatch(
    markdown,
    new RegExp(GENERIC_FENCE_RE.source, "gi"),
  );
  if (fenced) return fenced;

  const bare = markdown.match(BARE_PROPOSAL_RE);
  if (bare) return proposalFromJsonText(bare[0]);

  return null;
}

function stripFencedBlocksContainingProposal(
  markdown: string,
  re: RegExp,
): string {
  return markdown.replace(re, (block, inner) =>
    proposalFromJsonText(inner) ? "" : block,
  );
}

export function stripProposalBlock(markdown: string): string {
  let out = stripFencedBlocksContainingProposal(
    markdown,
    new RegExp(CAREWORK_PROPOSAL_FENCE_RE.source, "gi"),
  );
  out = stripFencedBlocksContainingProposal(
    out,
    new RegExp(GENERIC_FENCE_RE.source, "gi"),
  );
  const bare = out.match(BARE_PROPOSAL_RE);
  if (bare && proposalFromJsonText(bare[0])) {
    out = out.replace(bare[0], "");
  }
  return out.trim();
}

export const PROPOSAL_CONTRACT = `When the clinician asks you to GENERATE, CREATE, DRAFT, PLAN, REFINE, PIVOT, or REVERT a homework packet (phrases like "create the next homework", "draft a starter homework", "refine this homework", "pivot to a different direction", "revert to v3"), you MUST include your reasoning in markdown AND append exactly one fenced block:

\`\`\`carework-proposal
{
  "kind": "create" | "refine" | "pivot" | "revert",
  "title": "...",
  "summary": "...",
  "clinicianNote": "...",
  "dueAt": "YYYY-MM-DD",
  "iterationNote": "...",
  "revertToVersion": 3,
  "tasks": [{ "title": "...", "category": "medication", "frequency": "daily after breakfast", "learningMaterial": "", "detail": "... include any key specifics", "explanation": "1-2 short patient-facing sentences explaining WHY this task matters for the patient (second person, plain language)", "expectedLogFormat": "numeric" | "likert" | "checkbox" | "note" }]
}
\`\`\`

For these whole-packet requests:
- Emit exactly one \`carework-proposal\` block (do not use a generic \`\`\`json fence).
- Do NOT also emit a \`carework-actions\` block.
- The clinician UI renders an Apply card from this block — reasoning alone is not enough.

When the clinician is editing an **already assigned** active homework (no DRAFT NEXT HOMEWORK section in context), do NOT use \`carework-proposal\` for incremental edits (remove one task, tweak a title, etc.) — use \`carework-actions\` with T01… refs instead.

Use valid category ids: medication, lab, imaging, exercise, lifestyle, self_report, education, follow_up.
When building tasks, follow this order:
1) Create concrete task title + category list first.
2) Then, for each created task, derive and fill: expectedLogFormat, frequency, detail, and explanation ("why this task").

For each task, ALWAYS include \`frequency\` (examples: "daily", "weekly", "daily after breakfast", "once", "twice daily"), even if brief.
For each task, ALWAYS include \`learningMaterial\`:
- For education/learn tasks: automatically choose a valid online patient-education source and include source name + direct URL.
- Prefer trusted sources (e.g., MedlinePlus, CDC, NIH, AHA, ADA, NHS, major academic centers).
- If uncertain about a specific page, do NOT invent; use a trusted search URL (e.g., MedlinePlus search) instead.
- For non-education tasks, set it to "Not applicable".
Before returning JSON, validate that every task has non-empty \`frequency\` and \`learningMaterial\`.
For each task, set expectedLogFormat by reasoning from the task's measurement type (not category defaults): numeric for measurable values (e.g. glucose, blood pressure), likert for symptom severity scales (e.g. pain level), checkbox for completion/adherence, note for free-text journaling.`;
