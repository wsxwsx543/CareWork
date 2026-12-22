import clsx from "clsx";
import { useMemo } from "react";
import { Icon } from "@/components/ui/Icon";
import { ProgressTicks } from "@/components/ui/ProgressArc";
import { AiButton } from "@/components/ai/AiButton";
import { Instruction } from "@/components/ui/Instruction";
import { useIsCardUi } from "@/lib/uiDensity";
import {
  useCurrentHomework,
  useDashboardStore,
  useHomeworkForSelectedPatient,
} from "@/state/useDashboardStore";
import type { Homework } from "@/types";

const BAND_W = 220;
const BAND_GAP = 56;
const BAND_H = 116;
const TOP_PAD = 28;
const BOTTOM_PAD = 80; // room for revert arc and marginalia
const SIDE_PAD = 24;
const PIVOT_OFFSET = 26; // vertical fault line for pivots

function shortDate(d: string) {
  try {
    return new Date(d).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return d;
  }
}

interface LayoutNode {
  hw: Homework;
  /** Strata baseline shifts down across pivots, like a fault line. */
  baselineY: number;
  x: number;
}

interface HistoryTimelineProps {
  /** When embedded inside the homework view, render a compact panel with a close button. */
  embedded?: boolean;
}

export function HistoryTimeline({ embedded = false }: HistoryTimelineProps = {}) {
  const isCard = useIsCardUi();
  const homeworks = useHomeworkForSelectedPatient();
  const selectedId = useDashboardStore((s) => s.selectedHomeworkId);
  const phase = useDashboardStore((s) => s.phase);
  const iterateRevertSourceId = useDashboardStore(
    (s) => s.iterateRevertSourceId,
  );
  const selectIterateRevertSource = useDashboardStore(
    (s) => s.selectIterateRevertSource,
  );
  const select = useDashboardStore((s) => s.selectHomework);
  const setMainTab = useDashboardStore((s) => s.setMainTab);
  const setHistoryOpen = useDashboardStore((s) => s.setHistoryOpen);
  const currentHomework = useCurrentHomework();

  const inIterateReuse = phase === "iterate";

  const onSelectVersion = (homeworkId: string) => {
    if (phase === "iterate") {
      selectIterateRevertSource(homeworkId);
      return;
    }
    select(homeworkId);
    if (isCard) {
      setMainTab("current");
    }
  };

  const isBandSelected = (hw: Homework) => {
    if (inIterateReuse) {
      if (iterateRevertSourceId) return iterateRevertSourceId === hw.id;
      return hw.id === currentHomework?.id;
    }
    return selectedId === hw.id;
  };

  const layout = useMemo<LayoutNode[]>(() => {
    let baseline = TOP_PAD;
    const out: LayoutNode[] = [];
    homeworks.forEach((hw, i) => {
      if (hw.iterationType === "pivot" && i > 0) {
        baseline += PIVOT_OFFSET;
      }
      out.push({ hw, baselineY: baseline, x: SIDE_PAD + i * (BAND_W + BAND_GAP) });
    });
    return out;
  }, [homeworks]);

  if (homeworks.length === 0) {
    if (embedded) {
      return (
        <div className="flex items-center justify-between gap-3">
          <Instruction className="flex-1 text-[13px]">
            No iterations yet — once you assign a homework, future revisions will accrete here.
          </Instruction>
          <button
            type="button"
            onClick={() => setHistoryOpen(false)}
            className="text-ink-3 hover:text-ink"
            title="Collapse iteration history"
          >
            <Icon name="x" size={13} />
          </button>
        </div>
      );
    }
    return (
      <div>
        <div className="border-y border-rule-strong py-12 text-center">
          <div className="smallcaps">No iterations yet</div>
          <Instruction className="mx-auto mt-2 max-w-md justify-center text-[13.5px]">
            Once you assign a homework, future revisions will accrete here as a stratigraphy.
          </Instruction>
        </div>
      </div>
    );
  }

  const idToNode = new Map(layout.map((n) => [n.hw.id, n]));
  const totalWidth = layout[layout.length - 1].x + BAND_W + SIDE_PAD;
  const lastBaseline = layout.reduce((m, n) => Math.max(m, n.baselineY), TOP_PAD);
  const totalHeight = lastBaseline + BAND_H + BOTTOM_PAD;

  return (
    <div>
      <header
        className={clsx(
          "flex flex-wrap items-center justify-between gap-3",
          embedded ? "mb-2" : "mb-4",
        )}
      >
        <div className="flex items-end gap-3">
          <div>
            <div className="smallcaps">Stratigraphy</div>
            {embedded ? (
              <Instruction className="mt-0.5 text-[12.5px]">
                Click a band to view that version below.
              </Instruction>
            ) : (
              <h2 className="mt-1 font-serif text-[20px] font-medium text-ink">
                How this care plan has evolved
              </h2>
            )}
          </div>
          <AiButton
            mode="summary"
            label="Summarize history"
            title="One bullet per version — what shifted"
            prompt="Write a short markdown list (one bullet per version, oldest to newest) summarizing how this care plan has evolved. For each version, name what shifted (refine, pivot, revert), and the why in one short clause."
          />
        </div>
        <div className="flex items-center gap-4">
          <Legend />
          {embedded ? (
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="text-ink-3 hover:text-ink"
              title="Collapse iteration history"
            >
              <Icon name="x" size={14} />
            </button>
          ) : null}
        </div>
      </header>

      <div
        className={clsx(
          "overflow-x-auto pb-2",
          embedded && "max-h-[260px] overflow-y-auto",
        )}
      >
        <div
          className="relative"
          style={{ width: totalWidth, height: totalHeight, minWidth: "100%" }}
        >
          <svg
            className="pointer-events-none absolute inset-0"
            width={totalWidth}
            height={totalHeight}
          >
            {layout.map((node, i) => {
              if (i === 0) return null;
              const prev = layout[i - 1];
              const x1 = prev.x + BAND_W;
              const x2 = node.x;
              const y1 = prev.baselineY + BAND_H / 2;
              const y2 = node.baselineY + BAND_H / 2;
              const midX = (x1 + x2) / 2;
              const labelY = Math.min(y1, y2) - 10;

              if (node.hw.iterationType === "refine") {
                return (
                  <g key={`r_${node.hw.id}`}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#171513"
                      strokeWidth={1.25}
                    />
                    <text
                      x={midX}
                      y={labelY}
                      textAnchor="middle"
                      className="fill-ink-3 font-serif italic"
                      style={{ fontSize: 11 }}
                    >
                      refined
                    </text>
                  </g>
                );
              }

              if (node.hw.iterationType === "pivot") {
                // Fault line break: horizontal stub from parent, vertical drop, then horizontal stub into child.
                const stub = 14;
                return (
                  <g key={`p_${node.hw.id}`}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x1 + stub}
                      y2={y1}
                      stroke="#171513"
                      strokeWidth={1.25}
                    />
                    <line
                      x1={x1 + stub}
                      y1={y1}
                      x2={x1 + stub}
                      y2={y2}
                      stroke="#171513"
                      strokeWidth={1.25}
                      strokeDasharray="3 3"
                    />
                    <line
                      x1={x1 + stub}
                      y1={y2}
                      x2={x2}
                      y2={y2}
                      stroke="#171513"
                      strokeWidth={1.25}
                    />
                    <text
                      x={midX}
                      y={Math.max(y1, y2) - 8}
                      textAnchor="middle"
                      className="fill-ink-3 font-serif italic"
                      style={{ fontSize: 11 }}
                    >
                      pivoted
                    </text>
                  </g>
                );
              }

              if (node.hw.iterationType === "revert") {
                const sourceId = node.hw.revertedFromId;
                const source = sourceId ? idToNode.get(sourceId) : undefined;
                if (source) {
                  // Dotted parenthesis arc beneath the row from the new node back to the source.
                  const sx = node.x + BAND_W / 2;
                  const sy = node.baselineY + BAND_H;
                  const tx = source.x + BAND_W / 2;
                  const ty = source.baselineY + BAND_H;
                  const arcDepth = Math.max(28, BOTTOM_PAD - 26);
                  const baseY = Math.max(sy, ty) + arcDepth;
                  const cx = (sx + tx) / 2;
                  return (
                    <g key={`rev_${node.hw.id}`}>
                      <path
                        d={`M ${sx} ${sy} C ${sx} ${baseY}, ${tx} ${baseY}, ${tx} ${ty}`}
                        fill="none"
                        stroke="#171513"
                        strokeWidth={1.25}
                        strokeDasharray="2 4"
                      />
                      {/* faint line continuing forward at the new baseline */}
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#171513"
                        strokeOpacity={0.35}
                        strokeWidth={1}
                      />
                      <text
                        x={cx}
                        y={baseY + 14}
                        textAnchor="middle"
                        className="fill-ink-3 font-serif italic"
                        style={{ fontSize: 11 }}
                      >
                        reverted to v{source.hw.version}
                      </text>
                    </g>
                  );
                }
              }

              return null;
            })}
          </svg>

          {layout.map((node) => (
            <TimelineBand
              key={node.hw.id}
              hw={node.hw}
              x={node.x}
              y={node.baselineY}
              selected={isBandSelected(node.hw)}
              onSelect={() => onSelectVersion(node.hw.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function TimelineBand({
  hw,
  x,
  y,
  selected,
  onSelect,
}: {
  hw: Homework;
  x: number;
  y: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const total = hw.tasks.length;
  const done = hw.tasks.filter((t) => t.status === "done").length;
  const aspects = new Set(hw.tasks.map((t) => t.category)).size;
  const isActive = hw.status === "active";

  return (
    <div
      className={clsx(
        "group/band absolute flex flex-col gap-2 overflow-hidden rounded-md bg-paper p-3 text-left transition",
        "border border-rule hover:border-ink",
        isActive && "border-ink",
      )}
      style={{ left: x, top: y, width: BAND_W, height: BAND_H }}
    >
      <button
        type="button"
        onClick={onSelect}
        className="absolute inset-0 z-0 cursor-pointer"
        aria-label={`Select v${hw.version}`}
      />
      <div className="pointer-events-none relative z-10 flex items-center justify-between">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-[11px] tabular-nums text-ink">
            v{hw.version}
          </span>
          <span className="font-serif italic text-[11.5px] text-ink-3">
            {isActive ? "ongoing" : "archived"}
          </span>
        </div>
        {/* The date hides while the band is hovered so the Summarize pill can
            take its place without overlapping any text. */}
        <span
          className={clsx(
            "font-mono text-[10px] uppercase tracking-wider text-ink-3 transition-opacity",
            "group-hover/band:opacity-0 group-focus-within/band:opacity-0",
          )}
        >
          {shortDate(hw.createdAt)} → {shortDate(hw.dueAt)}
        </span>
      </div>

      <div className="pointer-events-none relative z-10 line-clamp-2 font-serif text-[14.5px] font-medium leading-snug text-ink">
        {hw.title}
      </div>

      <div className="pointer-events-none relative z-10 mt-auto flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] tabular-nums text-ink-3">
          {aspects} aspect{aspects === 1 ? "" : "s"} · {done}/{total}
        </span>
        <ProgressTicks done={done} total={total} />
      </div>

      {/* The Summarize AI button is hidden until the band is hovered or focused;
          it then appears where the date label was, so it never overlaps
          live text. z-30 keeps it above the band's own content layers but
          AiButton's popover itself escapes via portal so it lands above
          every other UI surface. */}
      <div
        className={clsx(
          "pointer-events-auto absolute right-2 top-2 z-30",
          "opacity-0 transition-opacity",
          "group-hover/band:opacity-100 group-focus-within/band:opacity-100",
        )}
      >
        <AiButton
          mode="summary"
          label="Summarize"
          title="Summarize this version"
          prompt={`Summarize homework v${hw.version} "${hw.title}" in 1–2 bullets — what it asked, what changed, and how it landed (max 30 words total).`}
        />
      </div>

      {selected ? (
        <span className="pointer-events-none absolute -bottom-px left-0 right-0 z-10 h-[2px] bg-accent" />
      ) : null}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex items-center gap-5 font-serif text-[11.5px] italic text-ink-3">
      <LegendItem label="refine" stroke="continuous" />
      <LegendItem label="pivot" stroke="break" />
      <LegendItem label="revert" stroke="dotted" />
    </div>
  );
}

function LegendItem({
  label,
  stroke,
}: {
  label: string;
  stroke: "continuous" | "break" | "dotted";
}) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg width="32" height="14" className="text-ink">
        {stroke === "continuous" && (
          <line x1="0" y1="7" x2="32" y2="7" stroke="currentColor" strokeWidth={1.25} />
        )}
        {stroke === "break" && (
          <>
            <line x1="0" y1="9" x2="11" y2="9" stroke="currentColor" strokeWidth={1.25} />
            <line
              x1="11"
              y1="9"
              x2="11"
              y2="4"
              stroke="currentColor"
              strokeWidth={1.25}
              strokeDasharray="2 2"
            />
            <line x1="11" y1="4" x2="32" y2="4" stroke="currentColor" strokeWidth={1.25} />
          </>
        )}
        {stroke === "dotted" && (
          <path
            d="M 0 4 C 8 14, 24 14, 32 4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.25}
            strokeDasharray="2 4"
          />
        )}
      </svg>
      <span>{label}</span>
    </span>
  );
}
