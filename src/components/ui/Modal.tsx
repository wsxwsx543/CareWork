import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Tailwind max-width class. Defaults to max-w-[540px]. */
  maxWidthClass?: string;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidthClass,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 px-4 py-6 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={clsx(
          "flex max-h-[88vh] w-full flex-col overflow-hidden rounded-lg border border-rule-strong bg-paper shadow-[0_30px_60px_-30px_rgba(23,21,19,0.45)]",
          maxWidthClass ?? "max-w-[540px]",
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {title ? (
          <header className="flex items-center justify-between border-b border-rule px-5 py-3">
            <h2 className="font-serif text-[18px] font-medium text-ink">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="text-ink-3 hover:text-ink"
              title="Close"
            >
              <Icon name="x" size={16} />
            </button>
          </header>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
