import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import {
  useDashboardStore,
  useFocusedHomework,
} from "@/state/useDashboardStore";

/**
 * Compact one-line evaluation headline rendered in the homework article
 * header when `phase === "evaluate"`. Clicking expands the right-rail
 * composer (where the full brief lives) so the clinician can see all of it.
 */
export function EvaluationHeadline() {
  const phase = useDashboardStore((s) => s.phase);
  const homework = useFocusedHomework();
  const briefs = useDashboardStore((s) => s.evaluationBriefs);
  const setComposerOpen = useDashboardStore((s) => s.setComposerOpen);

  if (phase !== "evaluate" || !homework) return null;

  const slot = briefs[homework.id];
  const brief = slot?.brief;
  const loading = !!slot?.loading;

  if (!brief && !loading && !slot?.error) return null;

  const showText = brief?.headline?.trim()
    ? brief.headline
    : loading
    ? "Drafting evaluation brief…"
    : slot?.error
    ? "Couldn't reach the copilot — open the brief to retry"
    : "Open the evaluation brief";

  return (
    <button
      type="button"
      onClick={() => setComposerOpen(true)}
      title="Open the full evaluation brief in the right rail"
      className={clsx(
        "inline-flex max-w-full items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1",
        "text-left transition hover:bg-accent/20",
      )}
    >
      <Icon name="ai" size={12} className="shrink-0 text-[#8a3b2b]" />
      <span className="font-mono text-[10px] uppercase tracking-widest text-[#8a3b2b]">
        Eval brief
      </span>
      <span className="font-sans text-[13px] leading-tight text-ink-2 truncate">
        {showText}
      </span>
      {loading ? (
        <span
          aria-hidden
          className="ml-0.5 inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-accent"
        />
      ) : null}
    </button>
  );
}
