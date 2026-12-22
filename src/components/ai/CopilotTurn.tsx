import { MarkdownWithRefs } from "@/components/ai/MarkdownWithRefs";
import { dropKindLabel } from "@/lib/dragToAi";
import { parseRefTag, refLabel } from "@/lib/refs";
import { Icon } from "@/components/ui/Icon";
import type { ChatMessageAttachment, Homework } from "@/types";

export function CopilotTurn({
  role,
  content,
  streaming = false,
  attachments,
  homework,
}: {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
  attachments?: ChatMessageAttachment[];
  homework?: Homework;
}) {
  if (role === "user") {
    return (
      <div className="flex flex-col items-end gap-1.5">
        {attachments && attachments.length > 0 ? (
          <div className="flex max-w-[88%] flex-wrap justify-end gap-1">
            {attachments.map((a, i) => {
              const target = a.refTag ? parseRefTag(a.refTag) : null;
              const refText = target
                ? refLabel(target, homework)
                : a.label;
              return (
                <span
                  key={`${a.kind}-${a.label}-${a.refTag ?? ""}-${i}`}
                  className="chip text-[10.5px]"
                >
                  {dropKindLabel(a.kind)}
                  <span className="text-ink-3"> · </span>
                  {refText}
                </span>
              );
            })}
          </div>
        ) : null}
        <div className="max-w-[88%] rounded-2xl rounded-tr-md border border-rule bg-paper-2 px-3.5 py-2 font-sans text-[14px] leading-relaxed text-ink shadow-[0_1px_0_rgba(23,21,19,0.06)] [&_*]:font-sans [&_p]:leading-relaxed">
          <MarkdownWithRefs>{content}</MarkdownWithRefs>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="smallcaps mb-1.5 inline-flex items-center gap-1.5 text-[#8a3b2b]">
        <Icon name="ai" size={12} />
        Assistant
      </div>
      <div className="relative">
        <MarkdownWithRefs>{content}</MarkdownWithRefs>
        {streaming ? <span className="care-caret" /> : null}
      </div>
    </div>
  );
}
