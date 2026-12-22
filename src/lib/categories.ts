import type { IconName } from "@/components/ui/Icon";
import type { TaskCategory } from "@/types";

export interface CategoryMeta {
  label: string;
  blurb: string;
  icon: IconName;
}

const meta: Record<TaskCategory, CategoryMeta> = {
  medication:  { label: "Medications", blurb: "Doses, timing, and titration steps", icon: "pill" },
  lab:         { label: "Labs",        blurb: "Bloodwork and levels to recheck",    icon: "flask" },
  imaging:     { label: "Imaging",     blurb: "Scans or tests to schedule",         icon: "scan" },
  exercise:    { label: "Exercise",    blurb: "Movement to build and protect function", icon: "dumbbell" },
  lifestyle:   { label: "Lifestyle",   blurb: "Habits that change between-session outcomes", icon: "sun" },
  self_report: { label: "Self-report", blurb: "What we want the patient to log",    icon: "clipboard" },
  education:   { label: "Learn",       blurb: "Short resources to read or watch",   icon: "book" },
  follow_up:   { label: "Follow-up",   blurb: "Visits or contacts to schedule",     icon: "calendar" },
};

export function categoryMeta(c: TaskCategory): CategoryMeta {
  return meta[c];
}

// Stable order in which sections render in the packet
export const sectionOrder: TaskCategory[] = [
  "medication",
  "lab",
  "imaging",
  "exercise",
  "lifestyle",
  "self_report",
  "education",
  "follow_up",
];
