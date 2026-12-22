import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { Instruction } from "@/components/ui/Instruction";
import { CopilotTurn } from "@/components/ai/CopilotTurn";
import { TextWithRefs } from "@/components/ai/TextWithRefs";
import { MarkdownWithRefs } from "@/components/ai/MarkdownWithRefs";
import {
  useDashboardStore,
  useFocusedHomework,
  useSelectedPatient,
} from "@/state/useDashboardStore";
import { ActionsCard } from "@/components/ai/ActionsCard";
import { DraftActionsNotice } from "@/components/ai/DraftActionsNotice";
import { DraftProposalNotice } from "@/components/ai/DraftProposalNotice";
import { ProposalCard } from "@/components/ai/ProposalCard";
import {
  buildPageBriefPrompt,
  buildSystemPrompt,
  extractProposal,
  fetchFollowups,
  streamChat,
  toApiMessages,
  type ApiMessage,
} from "@/lib/ai";
import { extractAiActions, stripActionsBlock } from "@/lib/aiActions";
import {
  shouldAutoApplyChatToDraft,
  shouldIncludeDraftInPrompt,
} from "@/lib/draftSession";
import { stripProposalBlock } from "@/lib/proposals";
import {
  aiContextKey,
  canSuggestChanges,
  dropKindLabel,
  hasDropPayload,
  readDropPayload,
  type CwDropPayload,
} from "@/lib/dragToAi";
import { parseRefTag, refLabel } from "@/lib/refs";
import { DensitySection } from "@/components/ui/DensitySection";
import { useIsConciseUi } from "@/lib/uiDensity";
import type { ChatMessage, Homework, Phase } from "@/types";

const slashPrompts: Record<Phase | "view", string[]> = {
  view: [
    "/explain what's on screen in plain language",
    "/summarize the homework in 3 bullets",
    "/highlight anything that looks off in this homework",
  ],
  create: [
    "/explain what should go in a first homework for this patient",
    "/suggest sections for a 4-week homework",
    "/draft homework with tasks for meds, labs, and lifestyle",
  ],
  evaluate: [
    "/explain this homework section by section",
    "/evaluate outcomes and flag gaps",
    "/summarize what the patient reported vs. what we need to follow up",
  ],
  iterate: [
    "/refine this homework based on visit outcomes",
    "/pivot to a sleep-focused direction",
    "/revert to an earlier stable version — which is safest?",
  ],
};

function newMsgId() {
  return `m_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Convert a raw ref tag like `[[s:lab]]` or `[[t:T03]]` into the same
 * human-readable label the inline RefChip uses (e.g. "Labs", "Task 03"), so
 * the "Dropped section · …" banner never shows raw bracket syntax. Falls
 * back to the raw tag if parsing fails.
 */
function prettyRefTag(tag: string, homework: Homework | undefined): string {
  const target = parseRefTag(tag);
  if (!target) return tag;
  return refLabel(target, homework);
}

export function AiDrawer() {
  const toggle = useDashboardStore((s) => s.toggleAiDrawer);
  const chips = useDashboardStore((s) => s.chips);
  const phase = useDashboardStore((s) => s.phase);
  const append = useDashboardStore((s) => s.appendChatMessage);
  const update = useDashboardStore((s) => s.updateChatMessage);
  const threadKey = useDashboardStore((s) => s.threadKey());
  const threads = useDashboardStore((s) => s.chatThreads);
  const pageBriefs = useDashboardStore((s) => s.pageBriefs);
  const setPageBrief = useDashboardStore((s) => s.setPageBrief);
  const aiContextItems = useDashboardStore((s) => s.aiContextItems);
  const addAiContext = useDashboardStore((s) => s.addAiContext);
  const removeAiContext = useDashboardStore((s) => s.removeAiContext);
  const clearAiContext = useDashboardStore((s) => s.clearAiContext);
  const patient = useSelectedPatient();
  const homework = useFocusedHomework();
  const draftComposerSnapshot = useDashboardStore((s) => s.draftComposerSnapshot);
  const composerDraftActive = useDashboardStore((s) => s.composerDraftActive);
  const iterateEditTarget = useDashboardStore((s) => s.iterateEditTarget);
  const isConcise = useIsConciseUi();

  const messages: ChatMessage[] = useMemo(
    () => threads[threadKey] ?? [],
    [threads, threadKey],
  );

  const pageBrief = pageBriefs[threadKey];
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [briefLoading, setBriefLoading] = useState(false);
  const [dropping, setDropping] = useState(false);
  const dragDepthRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const INPUT_MAX_HEIGHT = 128;

  const readingLabel = useMemo(() => {
    const parts: string[] = [];
    if (patient) parts.push(patient.name);
    if (homework) parts.push(`Hw No. ${String(homework.version).padStart(3, "0")}`);
    parts.push(phase ?? "viewing");
    return parts.join(" · ");
  }, [patient, homework, phase]);

  const refreshPageBrief = useCallback(async () => {
    setBriefLoading(true);
    const system = buildPageBriefPrompt({ chips, patient, homework, phase });
    let acc = "";
    await streamChat(
      { messages: [{ role: "system", content: system }, { role: "user", content: "Summarize the current page." }] },
      {
        onDelta: (d) => {
          acc += d;
        },
        onDone: (full) => {
          setPageBrief(threadKey, (full || acc).trim());
          setBriefLoading(false);
        },
        onError: () => setBriefLoading(false),
      },
    );
  }, [chips, patient, homework, phase, setPageBrief, threadKey]);

  useEffect(() => {
    if (messages.length === 0 && !pageBrief && !briefLoading) {
      refreshPageBrief();
    }
  }, [threadKey, messages.length, pageBrief, briefLoading, refreshPageBrief]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, threadKey]);

  const adjustInputHeight = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "0px";
    const next = Math.min(el.scrollHeight, INPUT_MAX_HEIGHT);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > INPUT_MAX_HEIGHT ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    adjustInputHeight();
  }, [input, adjustInputHeight]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const handleSend = async (override?: string, contextItems?: CwDropPayload[]) => {
    const text = (override ?? input).trim();
    if (!text || streaming) return;
    const attached = contextItems ?? [...aiContextItems];
    setInput("");
    clearAiContext();
    setStreaming(true);

    const userMsg: ChatMessage = {
      id: newMsgId(),
      role: "user",
      content: text,
      at: new Date().toISOString(),
      attachments:
        attached.length > 0
          ? attached.map((item) => ({
              kind: item.kind,
              label: item.label,
              refTag: item.refTag,
            }))
          : undefined,
    };
    append(userMsg);

    const pendingId = newMsgId();
    append({
      id: pendingId,
      role: "assistant",
      content: "",
      at: new Date().toISOString(),
      streaming: true,
    });

    const system = buildSystemPrompt({
      chips,
      patient,
      homework,
      phase,
      draftComposer: shouldIncludeDraftInPrompt({
        composerDraftActive,
        phase,
        iterateEditTarget,
      })
        ? draftComposerSnapshot
        : null,
      iterateEditTarget,
      contextItems: attached.length > 0 ? attached : undefined,
    });
    const apiMessages: ApiMessage[] = toApiMessages(system, messages, text);

    const ac = new AbortController();
    abortRef.current = ac;

    let acc = "";
    await streamChat(
      { messages: apiMessages },
      {
        signal: ac.signal,
        onDelta: (delta) => {
          acc += delta;
          update(pendingId, { content: acc });
        },
        onDone: (full) => {
          const content = full || acc;
          const proposal = extractProposal(content);
          const actions = extractAiActions(content);
          update(pendingId, {
            content,
            streaming: false,
            proposal: proposal ?? undefined,
            actions: actions ?? undefined,
          });
        },
        onError: (msg) => {
          update(pendingId, {
            content: `I couldn't reach DeepSeek. ${msg}`,
            streaming: false,
            error: true,
          });
        },
      },
    );

    setStreaming(false);
    abortRef.current = null;

    try {
      const finalMessages: ApiMessage[] = [
        ...apiMessages,
        { role: "assistant", content: acc },
      ];
      const followUps = await fetchFollowups({ messages: finalMessages });
      if (followUps.length > 0) {
        update(pendingId, { followUps });
      }
    } catch {
      // ignore
    }
  };

  const runDropAction = (action: "summarize" | "ask" | "suggest") => {
    if (aiContextItems.length === 0) return;
    const items = [...aiContextItems];
    const list = items
      .map((p, i) => {
        const kindLabel = dropKindLabel(p.kind).toLowerCase();
        const refSuffix = p.refTag
          ? ` (${prettyRefTag(p.refTag, homework)})`
          : "";
        return `${i + 1}. ${kindLabel} — "${p.label}"${refSuffix}`;
      })
      .join("\n");
    let prompt: string;
    if (action === "summarize") {
      prompt = `Summarize these ${items.length} attached item(s):\n${list}\n\nGive 2–3 short markdown bullets per item (or one grouped summary if they're closely related). Quote the most important phrases.`;
    } else if (action === "suggest") {
      prompt = `Propose concrete changes to these ${items.length} attached item(s):\n${list}\n\nUse the proposal or actions block format where appropriate, and explain each change in one short bullet first.`;
    } else {
      prompt = `Tell me what I should know about these ${items.length} attached item(s):\n${list}\n\nFor each: (1) what it says, (2) why it matters clinically, (3) any flags or follow-ups. Use compact markdown bullets and cite refs where useful.`;
    }
    void handleSend(prompt, items);
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (!hasDropPayload(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!dropping) setDropping(true);
  };

  const handleDragEnter = (e: React.DragEvent<HTMLElement>) => {
    if (!hasDropPayload(e)) return;
    dragDepthRef.current += 1;
    setDropping(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (!hasDropPayload(e)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDropping(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    const payload = readDropPayload(e);
    dragDepthRef.current = 0;
    setDropping(false);
    if (!payload) return;
    e.preventDefault();
    addAiContext(payload);
  };

  return (
    <aside
      data-no-ai-send
      className={clsx(
        "relative hidden xl:flex shrink-0 flex-col border-l border-rule bg-paper",
        isConcise ? "w-[360px]" : "w-[400px]",
      )}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {dropping ? (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center border-2 border-dashed border-accent/60 bg-accent/5">
          <div className="rounded-full border border-accent/50 bg-paper px-3 py-1 font-mono text-[10.5px] uppercase tracking-widest text-accent shadow-sm">
            Drop to attach as context
          </div>
        </div>
      ) : null}
      <header className={clsx("flex items-center justify-between border-b border-rule", isConcise ? "px-4 py-2.5" : "px-5 py-3.5")}>
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 smallcaps-ink text-[#8a3b2b]">
            <Icon name="ai" size={16} />
            AI Copilot
          </span>
          <span
            className={clsx(
              "rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest",
              phase
                ? "bg-accent text-paper"
                : "bg-rule/60 text-ink-3",
            )}
          >
            {phase ? `${phase} mode` : "viewing"}
          </span>
        </span>
        <div className="flex items-center gap-3">
          {messages.length > 0 ? (
            <button
              onClick={() => {
                useDashboardStore.setState((s) => {
                  const next = { ...s.chatThreads };
                  delete next[threadKey];
                  return { chatThreads: next };
                });
              }}
              className="smallcaps-ink hover:underline"
            >
              Clear
            </button>
          ) : null}
          <button onClick={() => toggle(false)} className="text-ink-3 hover:text-ink">
            <Icon name="x" size={15} />
          </button>
        </div>
      </header>

      <DensitySection
        title="Page reading"
        defaultOpen={false}
        standardClassName="border-b border-rule bg-paper-2/60 px-5 py-2.5"
        className="overflow-hidden rounded-b-md"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="smallcaps">Reading</span>
            <button
              type="button"
              onClick={refreshPageBrief}
              disabled={briefLoading}
              className="btn-ai shrink-0"
              title="Summarize this page"
            >
              <Icon
                name="ai"
                size={14}
                className={clsx(briefLoading && "animate-pulse")}
              />
              Summarize page
            </button>
          </div>
          {briefLoading ? (
            <p className="w-full font-serif italic text-[12.5px] leading-snug text-ink-2">
              Scanning the page…
            </p>
          ) : pageBrief ? (
            <div className="w-full text-[12.5px] leading-snug text-ink-2 [&_p]:font-serif [&_p]:italic [&_li]:font-serif [&_li]:italic">
              <MarkdownWithRefs>{pageBrief}</MarkdownWithRefs>
            </div>
          ) : (
            <p className="w-full font-serif italic text-[12.5px] leading-snug text-ink-2">
              {readingLabel}
            </p>
          )}
          {!isConcise ? (
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-3">
              {readingLabel} · context always on
            </p>
          ) : null}
        </div>
      </DensitySection>

      <div ref={scrollRef} className={clsx("flex-1 overflow-y-auto space-y-6", isConcise ? "px-4 py-4" : "px-5 py-5")}>
        {messages.length === 0 ? (
          <Empty phase={phase} onPick={handleSend} />
        ) : (
          messages.map((m) => (
            <MessageTurn
              key={m.id}
              message={m}
              homework={homework}
              onPick={handleSend}
            />
          ))
        )}
      </div>

      <div className={clsx("border-t border-rule", isConcise ? "px-4 py-3" : "px-5 py-4")}>
        {aiContextItems.length > 0 ? (
          <ContextAttachmentsBar
            items={aiContextItems}
            homework={homework}
            streaming={streaming}
            onRemove={removeAiContext}
            onAction={runDropAction}
          />
        ) : null}
        <div className="flex items-end gap-2 rounded-lg border border-rule-strong bg-paper p-2 focus-within:border-ink">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            rows={1}
            placeholder="Ask about what's on this page…"
            className="min-h-[2.25rem] flex-1 resize-none bg-transparent px-1 py-1.5 text-[13.5px] leading-snug text-ink outline-none placeholder:text-ink-3"
          />
          {streaming ? (
            <button onClick={stop} className="btn-outline shrink-0 rounded-full px-4">
              Stop
            </button>
          ) : (
            <button
              onClick={() => handleSend()}
              disabled={!input.trim()}
              className="btn-primary shrink-0 rounded-full px-4"
            >
              Send
            </button>
          )}
        </div>
        {!isConcise ? (
          <>
            <Instruction className="mt-2">
              Drag any component here to attach it as context for your question.
            </Instruction>
            <Instruction>
              Press Enter to send · Shift+Enter for a new line.
            </Instruction>
          </>
        ) : (
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-3">
            Enter to send · Shift+Enter for newline
          </p>
        )}
      </div>

    </aside>
  );
}

function Empty({
  phase,
  onPick,
}: {
  phase: Phase | null;
  onPick: (text: string) => void;
}) {
  return (
    <div>
      <div className="smallcaps">Try a prompt</div>
      <div className="mt-3 space-y-2">
        {slashPrompts[phase ?? "view"].map((p) => (
          <button
            key={p}
            onClick={() => onPick(p)}
            className="block w-full border-b border-rule pb-2 text-left font-serif italic text-[13.5px] text-ink-2 hover:border-ink hover:text-ink"
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}

function ContextAttachmentsBar({
  items,
  homework,
  streaming,
  onRemove,
  onAction,
}: {
  items: CwDropPayload[];
  homework: Homework | undefined;
  streaming: boolean;
  onRemove: (key: string) => void;
  onAction: (action: "summarize" | "ask" | "suggest") => void;
}) {
  const showSuggest = items.some((item) => canSuggestChanges(item.kind));
  return (
    <div className="mb-3 space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => {
          const key = aiContextKey(item);
          const refLabel = item.refTag
            ? prettyRefTag(item.refTag, homework)
            : item.label;
          return (
            <span
              key={key}
              className="chip inline-flex max-w-full items-center gap-1.5 pr-1"
              title={item.excerpt ?? item.label}
            >
              <span className="truncate">
                {dropKindLabel(item.kind)}
                <span className="text-ink-3"> · </span>
                {refLabel}
              </span>
              <button
                type="button"
                onClick={() => onRemove(key)}
                className="shrink-0 text-ink-3 hover:text-ink"
                title="Remove from context"
              >
                <Icon name="x" size={11} />
              </button>
            </span>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className="btn-ai"
          onClick={() => onAction("summarize")}
          disabled={streaming}
        >
          <Icon name="ai" size={14} />
          Summarize
        </button>
        <button
          type="button"
          className="btn-ai"
          onClick={() => onAction("ask")}
          disabled={streaming}
        >
          <Icon name="ai" size={14} />
          Ask
        </button>
        {showSuggest ? (
          <button
            type="button"
            className="btn-ai"
            onClick={() => onAction("suggest")}
            disabled={streaming}
          >
            <Icon name="ai" size={14} />
            Suggest
          </button>
        ) : null}
      </div>
    </div>
  );
}

function MessageTurn({
  message,
  homework,
  onPick,
}: {
  message: ChatMessage;
  homework: Homework | undefined;
  onPick: (text: string) => void;
}) {
  const phase = useDashboardStore((s) => s.phase);
  const composerDraftActive = useDashboardStore((s) => s.composerDraftActive);
  const iterateEditTarget = useDashboardStore((s) => s.iterateEditTarget);
  const draftApplyRecord = useDashboardStore(
    (s) => s.draftApplyByMessageId[message.id],
  );
  const showDraftAutoApply =
    Boolean(draftApplyRecord) ||
    shouldAutoApplyChatToDraft({
      composerDraftActive,
      phase,
      iterateEditTarget,
      actions: message.actions,
    });

  if (message.role === "user") {
    return (
      <CopilotTurn
        role="user"
        content={message.content}
        attachments={message.attachments}
        homework={homework}
      />
    );
  }

  const displayContent = stripActionsBlock(
    stripProposalBlock(message.content || ""),
  );

  return (
    <div>
      {message.error ? (
        <div>
          <div className="smallcaps mb-1.5">Assistant</div>
          <div className="border-l-2 border-ink pl-3 font-serif italic text-[13.5px] text-ink-2">
            {message.content}
          </div>
        </div>
      ) : (
        <CopilotTurn
          role="assistant"
          content={displayContent}
          streaming={message.streaming}
        />
      )}
      {message.proposal && !message.streaming ? (
        showDraftAutoApply ? (
          <DraftProposalNotice
            messageId={message.id}
            proposal={message.proposal}
          />
        ) : (
          <ProposalCard proposal={message.proposal} />
        )
      ) : null}
      {message.actions && message.actions.length > 0 && !message.streaming ? (
        showDraftAutoApply ? (
          <DraftActionsNotice
            messageId={message.id}
            actions={message.actions}
            target={
              draftApplyRecord?.target ??
              (phase === "iterate" ? "iterate" : "create")
            }
          />
        ) : (
          <ActionsCard messageId={message.id} actions={message.actions} />
        )
      ) : null}
      {message.followUps && message.followUps.length > 0 && !message.streaming ? (
        <div className="mt-4 border-t border-rule pt-3">
          <div className="smallcaps mb-2">Suggested follow-ups</div>
          <div className="flex flex-col gap-2">
            {message.followUps.map((f) => (
              <button
                key={f}
                onClick={() => onPick(f)}
                className="text-left font-serif italic text-[13px] text-ink-2 hover:text-ink"
              >
                <span className="font-mono not-italic text-ink-3">→ </span>
                <TextWithRefs homework={homework}>{f}</TextWithRefs>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
