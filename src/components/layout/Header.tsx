import clsx from "clsx";
import { Icon } from "@/components/ui/Icon";
import { useDashboardStore, useSelectedPatient } from "@/state/useDashboardStore";
import type { UiDensity } from "@/types";

export function Header() {
  const patient = useSelectedPatient();
  const toggleAi = useDashboardStore((s) => s.toggleAiDrawer);
  const aiOpen = useDashboardStore((s) => s.aiDrawerOpen);
  const density = useDashboardStore((s) => s.uiDensity);
  const setUiDensity = useDashboardStore((s) => s.setUiDensity);
  const setTutorialOpen = useDashboardStore((s) => s.setTutorialOpen);

  return (
    <>
      <header className="flex items-center gap-4 border-b border-rule bg-paper/60 px-6 py-3 backdrop-blur">
        <div className="flex items-baseline gap-3">
          <span className="font-serif text-[15px] font-semibold tracking-tight text-ink">
            CareWork
          </span>
          <span className="hidden lg:inline smallcaps">field notebook</span>
        </div>

        <div className="relative ml-6 max-w-sm flex-1">
          <Icon
            name="search"
            size={14}
            className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-ink-3"
          />
          <input
            placeholder="Search patients, homework, notes…"
            className="w-full border-0 border-b border-rule bg-transparent py-1.5 pl-5 pr-2 text-[13px] text-ink placeholder:text-ink-3 outline-none focus:border-ink"
          />
        </div>

        <div className="ml-auto flex items-center gap-4">
          <DensitySegmented value={density} onChange={setUiDensity} />
          <button
            type="button"
            data-tour="tutorial-button"
            data-track-action="ui.tutorial.open"
            onClick={() => setTutorialOpen(true)}
            className="btn-ghost text-[11px]"
            title="Open the workflow guide"
          >
            <span className="inline-flex items-center gap-1.5">
              <Icon name="help" size={13} />
              Guide
            </span>
          </button>
          <button
            type="button"
            data-tour="ai-toggle"
            data-track-action={aiOpen ? "ui.ai_drawer.close" : "ui.ai_drawer.open"}
            onClick={() => toggleAi()}
            className={clsx(
              "inline-flex h-8 w-8 items-center justify-center rounded-full border transition",
              aiOpen
                ? "border-[#c08b78]/55 bg-[#f7e6dc] text-[#7a3220] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
                : "border-transparent bg-transparent text-ink-3 hover:border-rule hover:bg-paper-2 hover:text-ink",
            )}
            title={aiOpen ? "Hide AI panel" : "Show AI panel"}
            aria-label={aiOpen ? "Hide AI panel" : "Show AI panel"}
            aria-expanded={aiOpen}
          >
            <Icon name="ai" size={16} />
          </button>
          <button className="btn-ghost text-ink-3 hover:text-ink" title="Notifications">
            <Icon name="bell" size={16} />
          </button>
          {patient ? (
            <div className="flex items-baseline gap-2 border-l border-rule pl-4">
              <span className="font-serif italic text-[14px] text-ink">
                {patient.name}
              </span>
              <span className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
                age {patient.age} · {patient.pronouns}
              </span>
            </div>
          ) : null}
        </div>
      </header>

    </>
  );
}

const DENSITY_OPTIONS: {
  id: UiDensity;
  label: string;
  title: string;
}[] = [
  {
    id: "standard",
    label: "Full",
    title: "Full layout — every detail inline.",
  },
  {
    id: "concise",
    label: "Concise",
    title: "Concise layout — secondary detail folds away.",
  },
  {
    id: "card",
    label: "Cards",
    title: "Card view — tasks as cards, edits via popups.",
  },
];

function DensitySegmented({
  value,
  onChange,
}: {
  value: UiDensity;
  onChange: (next: UiDensity) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Layout density"
      className="inline-flex items-center rounded-full border border-rule bg-paper-2/60 p-0.5"
    >
      {DENSITY_OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            role="radio"
            aria-checked={active}
            type="button"
            data-track-action={`ui.density.${opt.id}`}
            onClick={() => onChange(opt.id)}
            title={opt.title}
            className={clsx(
              "rounded-full px-2.5 py-[3px] font-mono text-[10px] uppercase tracking-widest transition",
              active
                ? "bg-ink text-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
                : "text-ink-3 hover:text-ink",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
