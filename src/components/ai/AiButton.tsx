import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Markdown } from "@/components/ai/Markdown";
import { Icon } from "@/components/ui/Icon";
import { buildSystemPrompt } from "@/lib/ai";
import { useAiAssist } from "@/lib/useAiAssist";
import {
  useDashboardStore,
  useFocusedHomework,
  useSelectedPatient,
} from "@/state/useDashboardStore";

export type AiButtonMode = "summary" | "assist";

interface BaseProps {
  mode: AiButtonMode;
  /** Instruction to the model. Will be combined with the page context. */
  prompt: string;
  /** Short hover label. */
  title?: string;
  /** Inline label next to the sparkle icon. */
  label?: string;
  className?: string;
  /** Optional spotlight target for the guided tour. */
  tourId?: string;
}

interface AssistProps extends BaseProps {
  mode: "assist";
  onAccept: (value: string) => void;
  acceptLabel?: string;
}

interface SummaryProps extends BaseProps {
  mode: "summary";
}

export type AiButtonProps = AssistProps | SummaryProps;

function useContextSystem(extra?: string): string {
  const chips = useDashboardStore((s) => s.chips);
  const phase = useDashboardStore((s) => s.phase);
  const patient = useSelectedPatient();
  const homework = useFocusedHomework();
  const base = buildSystemPrompt({ chips, patient, homework, phase });
  return [
    base,
    "Output a single, concise value. Do not greet, apologize, or explain.",
    "Do not use [[t:...]] / [[s:...]] tags. Do not produce fenced code blocks or proposal blocks.",
    extra,
  ]
    .filter(Boolean)
    .join("\n");
}

const POPOVER_WIDTH = 320;
const POPOVER_GAP = 4;
const VIEWPORT_MARGIN = 12;

interface PopoverPosition {
  top: number;
  left: number;
}

export function AiButton(props: AiButtonProps) {
  const [open, setOpen] = useState(false);
  const { run, pending, value, error, retry, discard } = useAiAssist();
  const system = useContextSystem(
    props.mode === "summary"
      ? "Return 1–3 short markdown bullets using `-` list syntax. You may use **bold** for key terms. No preamble or closing line."
      : "Return only the value as plain text — no list, no preamble, no markdown.",
  );

  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<PopoverPosition | null>(null);

  // Position the popover relative to the trigger button, but render it in a
  // portal at document.body so it always escapes parent stacking contexts
  // and `overflow:*` clipping (e.g. the timeline's horizontal scroller).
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
    const estHeight = popoverRef.current?.offsetHeight ?? 220;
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
    run({ system, user: props.prompt });
  }, [run, system, props.prompt]);

  const close = () => {
    discard();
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
      className="z-[60] rounded-xl border border-rule bg-paper p-3 shadow-[0_18px_36px_-18px_rgba(23,21,19,0.35)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-rule pb-1.5">
        <span className="inline-flex items-center gap-1.5 smallcaps-ink text-[#8a3b2b]">
          <Icon name="ai" size={12} />
          {props.mode === "summary" ? "AI summary" : "AI draft"}
        </span>
        <button
          type="button"
          onClick={close}
          className="text-ink-3 hover:text-ink"
        >
          <Icon name="x" size={11} />
        </button>
      </div>

      <div
        className={clsx(
          "mt-2 min-h-[42px] max-h-[180px] overflow-y-auto",
          props.mode === "assist" &&
            "whitespace-pre-wrap font-serif text-[13px] leading-snug text-ink-2",
        )}
      >
        {error ? (
          <span className="font-serif italic text-[13px] text-ink-3">{error}</span>
        ) : value ? (
          props.mode === "summary" ? (
            <Markdown compact>{value}</Markdown>
          ) : (
            <span className="font-serif text-[13px] leading-snug text-ink-2">
              {value}
            </span>
          )
        ) : pending ? (
          <span className="font-serif italic text-[13px] text-ink-3">Drafting…</span>
        ) : (
          <span className="font-serif italic text-[13px] text-ink-3">Empty.</span>
        )}
        {pending ? (
          <span className="care-caret font-serif text-[13px] text-ink-2" />
        ) : null}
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
        {props.mode === "assist" ? (
          <button
            type="button"
            onClick={() => {
              if (!value.trim()) return;
              props.onAccept(value.trim());
              setOpen(false);
            }}
            disabled={pending || !value.trim()}
            className="btn-accent text-[11px]"
          >
            {props.acceptLabel ?? "Accept"}
          </button>
        ) : (
          <button
            type="button"
            onClick={close}
            className="btn-ghost text-[11px]"
          >
            Close
          </button>
        )}
      </div>
    </div>
  ) : null;

  return (
    <span
      className={clsx("relative inline-flex items-center", props.className)}
      data-no-ai-send
      {...(props.tourId ? { "data-tour": props.tourId } : {})}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else start();
        }}
        title={props.title ?? "AI assist"}
        aria-expanded={open}
        className={clsx("btn-ai", open && "is-open")}
      >
        <Icon
          name="ai"
          size={14}
          className={clsx(pending && "animate-pulse")}
        />
        {props.label ?? (props.mode === "summary" ? "Summarize" : "AI")}
      </button>

      {popover ? createPortal(popover, document.body) : null}
    </span>
  );
}
