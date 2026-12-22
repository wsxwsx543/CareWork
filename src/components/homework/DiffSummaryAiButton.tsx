import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { buildSystemPrompt } from "@/lib/ai";
import { useAiAssist } from "@/lib/useAiAssist";
import {
  useDashboardStore,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import { categoryMeta } from "@/lib/categories";
import type { Homework } from "@/types";
import type { HomeworkDiff } from "@/components/homework/iterateController";

interface DiffSummaryAiButtonProps {
  previous: Homework;
  composerTitle: string;
  diff: HomeworkDiff;
  onApply: (text: string) => void;
}

const POPOVER_WIDTH = 340;
const POPOVER_GAP = 6;
const VIEWPORT_MARGIN = 12;

interface PopoverPosition {
  top: number;
  left: number;
}

const HEADER_FIELD_LABEL: Record<string, string> = {
  title: "Title",
  summary: "Summary",
  clinicianNote: "Clinician note",
  dueAt: "Due date",
};

const TASK_FIELD_LABEL: Record<string, string> = {
  category: "Category",
  detail: "Detail",
  explanation: "Why this task",
};

function renderDiffForPrompt(diff: HomeworkDiff): string {
  // Flatten the structured diff into a readable text block for the model.
  // We keep it compact but explicit so the summary can faithfully reflect
  // header/task changes without inventing details.
  const lines: string[] = [];
  if (diff.headerChanges.length > 0) {
    lines.push("Header changes:");
    for (const c of diff.headerChanges) {
      const label = HEADER_FIELD_LABEL[c.field] ?? c.field;
      lines.push(
        `  - ${label}: "${c.before || "(empty)"}" -> "${c.after || "(empty)"}"`,
      );
    }
  } else {
    lines.push("Header changes: (none)");
  }
  if (diff.added.length > 0) {
    lines.push("Added tasks:");
    for (const t of diff.added) {
      lines.push(`  + [${categoryMeta(t.category).label}] ${t.title}`);
      if (t.detail) lines.push(`      detail: ${t.detail}`);
      if (t.explanation) lines.push(`      why: ${t.explanation}`);
    }
  }
  if (diff.removed.length > 0) {
    lines.push("Removed tasks:");
    for (const t of diff.removed) {
      lines.push(`  - [${categoryMeta(t.category).label}] ${t.title}`);
    }
  }
  if (diff.modified.length > 0) {
    lines.push("Modified tasks:");
    for (const t of diff.modified) {
      lines.push(`  ~ [${categoryMeta(t.category).label}] ${t.title}`);
      for (const ch of t.changes) {
        const label = TASK_FIELD_LABEL[ch.field] ?? ch.field;
        lines.push(
          `      ${label}: "${ch.before || "(empty)"}" -> "${ch.after || "(empty)"}"`,
        );
      }
    }
  }
  lines.push(`Unchanged tasks: ${diff.unchanged}`);
  return lines.join("\n");
}

export function DiffSummaryAiButton({
  previous,
  composerTitle,
  diff,
  onApply,
}: DiffSummaryAiButtonProps) {
  const chips = useDashboardStore((s) => s.chips);
  const phase = useDashboardStore((s) => s.phase);
  const patient = useSelectedPatient();
  const { run, pending, value, error, retry, discard } = useAiAssist();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<PopoverPosition | null>(null);

  const totalChanges =
    diff.headerChanges.length +
    diff.added.length +
    diff.removed.length +
    diff.modified.length;

  const computePosition = useCallback((): PopoverPosition | null => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = rect.right - POPOVER_WIDTH;
    if (left < VIEWPORT_MARGIN) left = VIEWPORT_MARGIN;
    if (left + POPOVER_WIDTH > vw - VIEWPORT_MARGIN) {
      left = vw - POPOVER_WIDTH - VIEWPORT_MARGIN;
    }
    let top = rect.bottom + POPOVER_GAP;
    const estHeight = popoverRef.current?.offsetHeight ?? 200;
    if (top + estHeight > vh - VIEWPORT_MARGIN) {
      top = Math.max(VIEWPORT_MARGIN, rect.top - estHeight - POPOVER_GAP);
    }
    return { top, left };
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    setPos(computePosition());
  }, [open, computePosition]);

  useEffect(() => {
    if (!open) return;
    const update = () => setPos(computePosition());
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, computePosition]);

  const start = useCallback(() => {
    setOpen(true);
    const prevLabel = `No. ${String(previous.version).padStart(3, "0")}`;
    const nextTitle = composerTitle.trim() || previous.title;
    const diffBlock = renderDiffForPrompt(diff);
    const system =
      buildSystemPrompt({ chips, patient, homework: previous, phase }) +
      `\n\nYou are summarizing how the NEXT homework (working title "${nextTitle}") differs from the previous homework (${prevLabel}: "${previous.title}"). Use the structured diff below as the only source of truth — do not invent changes that are not listed.

DIFF:
${diffBlock}

Write a 2-3 sentence plain-language paragraph for a busy clinician describing:
1. The overall shape of the iteration (mostly carrying forward, meaningful tweak, or substantial rework).
2. The most important task changes (added/removed/modified) and why they matter, grounded in the diff.
3. Any header-level changes (e.g. due date push, summary rewrite) when present.

Use second-person, no markdown, no bullets, no headers — just one short paragraph. Do not greet, apologize, or explain what you are doing.`;
    void run({ system, user: "Summarize this refinement diff now." });
  }, [run, chips, patient, previous, phase, composerTitle, diff]);

  const close = () => {
    discard();
    setOpen(false);
  };

  const apply = () => {
    const text = value.trim();
    if (!text) return;
    onApply(text);
    setOpen(false);
  };

  const popover = open ? (
    <div
      ref={popoverRef}
      role="dialog"
      data-no-ai-send
      style={{
        position: "fixed",
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        width: POPOVER_WIDTH,
        visibility: pos ? "visible" : "hidden",
      }}
      className="z-[60] rounded-xl border border-rule bg-paper p-3 shadow-[0_22px_42px_-18px_rgba(23,21,19,0.35)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-rule pb-1.5">
        <span className="inline-flex items-center gap-1.5 smallcaps-ink text-[#8a3b2b]">
          <Icon name="ai" size={12} />
          AI diff summary
        </span>
        <button
          type="button"
          onClick={close}
          className="text-ink-3 hover:text-ink"
          title="Close"
        >
          <Icon name="x" size={11} />
        </button>
      </div>

      <div className="mt-2 max-h-[240px] overflow-y-auto pr-1">
        {error ? (
          <p className="font-serif italic text-[13px] text-ink-3">{error}</p>
        ) : value ? (
          <p className="font-serif text-[13px] leading-snug text-ink">
            {value}
            {pending ? <span className="care-caret ml-1" /> : null}
          </p>
        ) : pending ? (
          <p className="font-serif italic text-[13px] text-ink-3">
            Reading the diff
            <span className="care-caret ml-1" />
          </p>
        ) : (
          <p className="font-serif italic text-[13px] text-ink-3">Empty.</p>
        )}
      </div>

      <div className="mt-2 flex items-center justify-end gap-1 border-t border-rule pt-2">
        <button
          type="button"
          onClick={() => retry()}
          disabled={pending}
          className="btn-ghost text-[11px]"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={apply}
          disabled={pending || !value.trim()}
          className="btn-accent text-[11px]"
          title="Apply this summary to the iteration note"
        >
          Use as note
        </button>
      </div>
    </div>
  ) : null;

  return (
    <span className="relative inline-flex" data-no-ai-send>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else start();
        }}
        title="AI: write a plain-language summary of how the next homework differs from this one"
        aria-expanded={open}
        disabled={totalChanges === 0}
        className={clsx("btn-ai", pending && "opacity-80")}
      >
        <Icon
          name="ai"
          size={11}
          className={clsx("mr-1", pending && "animate-pulse")}
        />
        Summarize
      </button>

      {popover ? createPortal(popover, document.body) : null}
    </span>
  );
}
