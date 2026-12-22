import { useEffect, useLayoutEffect, useRef } from "react";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import {
  useCurrentHomework,
  useDashboardStore,
  useHomeworkForSelectedPatient,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import { needsEvaluation } from "@/lib/evaluation";
import { useIsConciseUi } from "@/lib/uiDensity";

function shortDate(iso?: string): string | undefined {
  if (!iso) return undefined;
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

export function MainTabs() {
  const isConcise = useIsConciseUi();
  const setTab = useDashboardStore((s) => s.setMainTab);
  const phase = useDashboardStore((s) => s.phase);
  const selectedHomeworkId = useDashboardStore((s) => s.selectedHomeworkId);
  const selectHomework = useDashboardStore((s) => s.selectHomework);
  const selectIterateRevertSource = useDashboardStore(
    (s) => s.selectIterateRevertSource,
  );
  const iterateRevertSourceId = useDashboardStore(
    (s) => s.iterateRevertSourceId,
  );
  const setIterateRevertSourceId = useDashboardStore(
    (s) => s.setIterateRevertSourceId,
  );
  const historyOpen = useDashboardStore((s) => s.historyOpen);
  const setHistoryOpen = useDashboardStore((s) => s.setHistoryOpen);
  const history = useHomeworkForSelectedPatient();
  const activeHomework = useCurrentHomework();
  const patient = useSelectedPatient();
  const currentNeedsEval = needsEvaluation(activeHomework, patient);

  const inMode = phase !== null;
  const currentLabel =
    phase === "create"
      ? "Creating homework"
      : phase === "evaluate"
      ? "Review homework"
      : phase === "iterate"
      ? "Iterating homework"
      : "Current homework";

  const priorPackets = history
    .filter((hw) => hw.status !== "active")
    .sort((a, b) => a.version - b.version);

  const accentedPill = inMode;
  const inIterateReuse = phase === "iterate";
  const currentActive = inIterateReuse
    ? iterateRevertSourceId === null
    : selectedHomeworkId === null;
  const currentDate = activeHomework ? shortDate(activeHomework.createdAt) : undefined;

  // Auto-center the currently-selected tab inside the horizontally
  // scrollable strip whenever the focused version changes. Without this the
  // user has to manually scroll to find which tab is highlighted when there
  // are more tabs than fit. useLayoutEffect runs before paint so the scroll
  // happens without a visible jump.
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const tab = scroller.querySelector<HTMLElement>("[data-active='true']");
    if (!tab) return;
    const overflowing = scroller.scrollWidth > scroller.clientWidth + 1;
    if (!overflowing) return;
    const target =
      tab.offsetLeft - (scroller.clientWidth - tab.offsetWidth) / 2;
    scroller.scrollTo({
      left: Math.max(0, target),
      behavior: "smooth",
    });
  }, [
    selectedHomeworkId,
    iterateRevertSourceId,
    currentActive,
    accentedPill,
    priorPackets.length,
  ]);

  // Show fade-out hints on whichever edges of the scroll strip have hidden
  // content, so the user notices the scroll affordance.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const wrap = wrapRef.current;
    if (!scroller || !wrap) return;
    const update = () => {
      const overflowing = scroller.scrollWidth > scroller.clientWidth + 1;
      wrap.dataset.overflow = overflowing ? "true" : "false";
      wrap.dataset.atStart = scroller.scrollLeft <= 1 ? "true" : "false";
      wrap.dataset.atEnd =
        scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 1
          ? "true"
          : "false";
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [priorPackets.length]);

  return (
    <div className={clsx("flex w-full flex-col", isConcise ? "py-2" : "py-3")}>
      <div
        className={clsx(
          "flex w-full items-center gap-3",
          isConcise ? "min-h-[40px]" : "min-h-[48px]",
        )}
      >
        <div className="hidden xl:block xl:basis-[180px] xl:shrink-0" aria-hidden />

        <div className="min-w-0 flex-1 flex items-center justify-center">
          <div ref={wrapRef} className="carework-tabstrip-wrap">
            <div
              ref={scrollerRef}
              className={clsx(
                "carework-tabstrip flex max-w-full items-center overflow-x-auto",
                isConcise ? "gap-6 px-4 py-2" : "gap-10 px-5 py-2.5",
                "rounded-full border border-rule/60 bg-paper-2/75",
                "shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]",
                // justify-center keeps few tabs centered; once the strip
                // overflows the browser collapses justify-content (since
                // there's no free space) and the tabs flow naturally so
                // scroll works as expected.
                "justify-center",
              )}
            >
            {priorPackets.map((hw) => {
              const isSelected = inIterateReuse
                ? iterateRevertSourceId === hw.id
                : selectedHomeworkId === hw.id;
              return (
                <HomeworkTab
                  key={hw.id}
                  label={`Hw No. ${String(hw.version).padStart(3, "0")}`}
                  date={shortDate(hw.createdAt)}
                  active={isSelected}
                  onClick={() => {
                    if (phase === "iterate") {
                      selectIterateRevertSource(hw.id);
                      return;
                    }
                    selectHomework(hw.id);
                    setTab("current");
                  }}
                  title={`View this version`}
                />
              );
            })}
            <HomeworkTab
              label={currentLabel}
              date={accentedPill ? undefined : currentDate}
              active={currentActive}
              accentedPill={accentedPill}
              needsEval={currentNeedsEval}
              onClick={() => {
                if (inIterateReuse) {
                  setIterateRevertSourceId(null);
                  return;
                }
                setTab("current");
                selectHomework(null);
              }}
              title={
                currentNeedsEval
                  ? "Current homework — ready for evaluation"
                  : "Return to the live, active homework"
              }
            />
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => setHistoryOpen(!historyOpen)}
            aria-expanded={historyOpen}
            className={clsx(
              "inline-flex h-[48px] items-center gap-1.5 font-serif text-[16px] leading-none transition",
              historyOpen
                ? "font-semibold text-ink"
                : "text-ink-3 hover:text-ink",
            )}
            title={historyOpen ? "Collapse iteration history" : "Expand iteration history"}
          >
            Iteration history
            <Icon name={historyOpen ? "chevron-up" : "chevron-down"} size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}

function HomeworkTab({
  label,
  date,
  active,
  accentedPill,
  needsEval,
  onClick,
  title,
}: {
  label: string;
  date?: string;
  active: boolean;
  accentedPill?: boolean;
  needsEval?: boolean;
  onClick: () => void;
  title?: string;
}) {
  const isConcise = useIsConciseUi();
  if (accentedPill) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        data-active={active ? "true" : undefined}
        className={clsx(
          "relative shrink-0 rounded-full bg-accent font-serif font-semibold leading-none text-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition whitespace-nowrap",
          isConcise ? "px-2.5 py-1 text-[13px]" : "px-3 py-1.5 text-[15px]",
        )}
      >
        <span className="inline-flex items-center gap-1.5">
          {label}
          {needsEval ? <TabEvalDot variant="onAccent" /> : null}
        </span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      data-active={active ? "true" : undefined}
      className={clsx(
        "flex shrink-0 flex-col items-center justify-center gap-0.5 leading-none whitespace-nowrap transition",
        active ? "text-ink" : "text-ink-3 hover:text-ink",
      )}
    >
      <span
        className={clsx(
          "inline-flex items-center gap-1.5 whitespace-nowrap font-serif text-[16px] leading-none",
          // A small weight bump on the active tab keeps the
          // selected version legible now that the underline accent
          // is gone.
          active ? "font-bold" : "font-semibold",
        )}
      >
        {label}
        {needsEval ? <TabEvalDot /> : null}
      </span>
      {date ? (
        <span
          className={clsx(
            "whitespace-nowrap font-mono text-[10px] uppercase tracking-wider leading-none",
            active ? "text-ink-2" : "text-ink-3",
          )}
        >
          {date}
        </span>
      ) : null}
    </button>
  );
}

function TabEvalDot({ variant = "default" }: { variant?: "default" | "onAccent" }) {
  return (
    <span
      aria-label="Ready for evaluation"
      className={clsx(
        "inline-flex h-2 w-2 shrink-0 rounded-full",
        variant === "onAccent" ? "bg-paper" : "bg-accent",
      )}
    />
  );
}
