import { sectionOrder, categoryMeta } from "@/lib/categories";
import type { Homework, HomeworkTask, RefTarget, TaskCategory } from "@/types";

export interface RefIndexEntry {
  refId: string;
  kind: "task" | "section";
  label: string;
  category?: TaskCategory;
  task?: HomeworkTask;
}

/** Stable task ref ids T01, T02… by sectionOrder then position in packet. */
export function orderedTasks(hw: Homework): HomeworkTask[] {
  const byCat = new Map<TaskCategory, HomeworkTask[]>();
  for (const t of hw.tasks) {
    const arr = byCat.get(t.category) ?? [];
    arr.push(t);
    byCat.set(t.category, arr);
  }
  const out: HomeworkTask[] = [];
  for (const cat of sectionOrder) {
    const tasks = byCat.get(cat);
    if (tasks) out.push(...tasks);
  }
  return out;
}

export function taskRefId(hw: Homework, task: HomeworkTask): string {
  const ordered = orderedTasks(hw);
  const idx = ordered.findIndex((t) => t.id === task.id);
  return `T${String(idx + 1).padStart(2, "0")}`;
}

export function buildRefIndex(hw: Homework): RefIndexEntry[] {
  const entries: RefIndexEntry[] = [];
  const ordered = orderedTasks(hw);
  for (const t of ordered) {
    const refId = taskRefId(hw, t);
    entries.push({
      refId,
      kind: "task",
      label: t.title,
      category: t.category,
      task: t,
    });
  }
  const cats = new Set(hw.tasks.map((t) => t.category));
  for (const cat of sectionOrder) {
    if (!cats.has(cat)) continue;
    entries.push({
      refId: cat,
      kind: "section",
      label: categoryMeta(cat).label,
      category: cat,
    });
  }
  return entries;
}

export function formatRefIndex(hw: Homework): string {
  const lines: string[] = ["Reference index:"];
  for (const t of orderedTasks(hw)) {
    const refId = taskRefId(hw, t);
    const catLabel = categoryMeta(t.category).label;
    lines.push(`  ${refId}  [${catLabel}]   ${t.title}`);
  }
  const cats = [...new Set(hw.tasks.map((t) => t.category))];
  lines.push(`Sections: ${cats.join(", ")}`);
  lines.push(
    "When you mention a task or section, wrap it as [[t:Txx]] or [[s:category_id]] (e.g. [[s:medication]]). Use canonical ids only.",
  );
  return lines.join("\n");
}

export function parseRefTag(tag: string): RefTarget | null {
  const m = tag.match(/^\[\[(t|s):([^\]]+)\]\]$/);
  if (!m) return null;
  return { kind: m[1] === "t" ? "task" : "section", id: m[2] };
}

const REF_TAG_RE = /\[\[(t|s):([^\]]+)\]\]/g;

export function refDataAttr(target: RefTarget): string {
  return `${target.kind}:${target.id}`;
}

export function refLabel(target: RefTarget, hw?: Homework): string {
  if (target.kind === "section") {
    try {
      return categoryMeta(target.id as TaskCategory).label;
    } catch {
      return target.id;
    }
  }
  if (hw) {
    const t = orderedTasks(hw).find((x) => taskRefId(hw, x) === target.id);
    if (t) return `Task ${target.id.replace(/^T/, "")}`;
  }
  return `Task ${target.id}`;
}

export type RefSegment =
  | { type: "text"; value: string }
  | { type: "ref"; target: RefTarget; raw: string };

export function splitRefTags(text: string): RefSegment[] {
  const segments: RefSegment[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  const re = new RegExp(REF_TAG_RE.source, "g");
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      segments.push({ type: "text", value: text.slice(last, m.index) });
    }
    const kind = m[1] === "t" ? "task" : "section";
    const id = m[2];
    segments.push({
      type: "ref",
      target: { kind, id },
      raw: m[0],
    });
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    segments.push({ type: "text", value: text.slice(last) });
  }
  return segments;
}
