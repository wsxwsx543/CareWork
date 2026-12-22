import type { ComposerValue, DraftTask } from "@/components/homework/HomeworkComposer";

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase();
}

function isFilledTask(task: DraftTask): boolean {
  return task.title.trim().length > 0;
}

let mergeCounter = 0;
function freshAiTaskId(): string {
  return `ai_${Date.now()}_${++mergeCounter}`;
}

export interface MergeComposerDraftOptions {
  /** Homework baseline titles (refine/iterate). Filled composer tasks matching these are not treated as user-added. */
  baselineTitles?: string[];
}

/**
 * Apply an AI-generated homework draft without discarding tasks the clinician
 * already authored in the composer.
 */
export function mergeAiDraftIntoComposer(
  current: ComposerValue,
  ai: ComposerValue,
  options: MergeComposerDraftOptions = {},
): ComposerValue {
  const baseline = new Set(
    (options.baselineTitles ?? []).map(normalizeTitle).filter(Boolean),
  );

  const userAuthoredTasks = current.tasks.filter((task) => {
    if (!isFilledTask(task)) return false;
    if (baseline.size === 0) return true;
    return !baseline.has(normalizeTitle(task.title));
  });

  const aiTasks = ai.tasks.filter(isFilledTask).map((task) => ({
    ...task,
    id: task.id.startsWith("ai_") ? task.id : freshAiTaskId(),
  }));

  const aiTitles = new Set(aiTasks.map((t) => normalizeTitle(t.title)));
  const preservedUserTasks = userAuthoredTasks.filter(
    (t) => !aiTitles.has(normalizeTitle(t.title)),
  );

  const mergedTasks = [...aiTasks, ...preservedUserTasks];

  return {
    title: ai.title.trim() || current.title,
    summary: ai.summary.trim() || current.summary,
    clinicianNote: ai.clinicianNote?.trim()
      ? ai.clinicianNote
      : current.clinicianNote,
    dueAt: ai.dueAt || current.dueAt,
    tasks:
      mergedTasks.length > 0
        ? mergedTasks
        : current.tasks.some(isFilledTask)
          ? current.tasks
          : ai.tasks,
  };
}
