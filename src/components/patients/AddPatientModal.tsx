import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { CopilotTurn } from "@/components/ai/CopilotTurn";
import { Modal } from "@/components/ui/Modal";
import { Instruction } from "@/components/ui/Instruction";
import { useDashboardStore, type PatientDraft } from "@/state/useDashboardStore";
import type { Patient } from "@/types";

type Mode = "manual" | "chat";

interface AddPatientModalProps {
  open: boolean;
  onClose: () => void;
}

interface DraftState {
  name: string;
  age: string;
  pronouns: string;
  primaryCondition: string;
  ehrSummary: string;
  medications: string;
  recentLabs: string;
}

const emptyDraft: DraftState = {
  name: "",
  age: "",
  pronouns: "",
  primaryCondition: "",
  ehrSummary: "",
  medications: "",
  recentLabs: "",
};

export function AddPatientModal({ open, onClose }: AddPatientModalProps) {
  const [mode, setMode] = useState<Mode>("manual");
  const [draft, setDraft] = useState<DraftState>(emptyDraft);

  const addPatient = useDashboardStore((s) => s.addPatient);
  const selectPatient = useDashboardStore((s) => s.selectPatient);
  const setMainTab = useDashboardStore((s) => s.setMainTab);
  const setPhase = useDashboardStore((s) => s.setPhase);

  useEffect(() => {
    if (open) {
      setMode("manual");
      setDraft(emptyDraft);
    }
  }, [open]);

  const canSave = draft.name.trim().length > 0;

  const handleSave = () => {
    if (!canSave) return;
    const patientDraft: PatientDraft = {
      name: draft.name.trim(),
      age: draft.age ? Number.parseInt(draft.age, 10) || 0 : undefined,
      pronouns: draft.pronouns.trim() || undefined,
      primaryCondition: draft.primaryCondition.trim() || undefined,
      ehrSummary: draft.ehrSummary.trim() || undefined,
      medications: parseMedications(draft.medications),
      recentLabs: parseLabs(draft.recentLabs),
    };
    const id = addPatient(patientDraft);
    selectPatient(id);
    setMainTab("current");
    setPhase("create");
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Add patient">
      <div className="-mt-1 mb-3 flex gap-4 border-b border-rule">
        <TabBtn active={mode === "manual"} onClick={() => setMode("manual")}>
          Manual
        </TabBtn>
        <TabBtn active={mode === "chat"} onClick={() => setMode("chat")}>
          AI chat
        </TabBtn>
      </div>

      {mode === "manual" ? (
        <ManualForm draft={draft} setDraft={setDraft} />
      ) : (
        <ChatForm
          draft={draft}
          setDraft={setDraft}
          onSwitchToManual={() => setMode("manual")}
        />
      )}

      <footer className="mt-5 flex items-center justify-between gap-2 border-t border-rule pt-3">
        <Instruction>
          Saving lands you in Create mode for this patient's first homework.
        </Instruction>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="btn-accent"
          >
            Save new patient
          </button>
        </div>
      </footer>
    </Modal>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "relative pb-2 font-mono text-[12px] uppercase tracking-widest transition",
        active ? "text-ink" : "text-ink-3 hover:text-ink",
      )}
    >
      {children}
      {active ? (
        <span className="absolute -bottom-px left-0 right-0 h-[2px] bg-ink" />
      ) : null}
    </button>
  );
}

function ManualForm({
  draft,
  setDraft,
}: {
  draft: DraftState;
  setDraft: React.Dispatch<React.SetStateAction<DraftState>>;
}) {
  const set =
    <K extends keyof DraftState>(key: K) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft((d) => ({ ...d, [key]: e.target.value }));

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="smallcaps">Name</label>
        <input
          autoFocus
          value={draft.name}
          onChange={set("name")}
          placeholder="Full name (required)"
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-serif text-[15px] text-ink outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <div>
        <label className="smallcaps">Pronouns</label>
        <input
          value={draft.pronouns}
          onChange={set("pronouns")}
          placeholder="she/her, he/him, they/them…"
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-serif text-[14px] text-ink outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <div>
        <label className="smallcaps">Age</label>
        <input
          value={draft.age}
          onChange={set("age")}
          placeholder="e.g. 58"
          inputMode="numeric"
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-mono text-[14px] tabular-nums text-ink outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="smallcaps">Primary condition</label>
        <input
          value={draft.primaryCondition}
          onChange={set("primaryCondition")}
          placeholder="e.g. Type 2 diabetes"
          className="mt-1 w-full border-0 border-b border-rule bg-transparent py-1 font-serif text-[14px] text-ink outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="smallcaps">EHR summary</label>
        <textarea
          value={draft.ehrSummary}
          onChange={set("ehrSummary")}
          rows={2}
          placeholder="One-line orientation the next clinician should see…"
          className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1 font-serif italic text-[13.5px] text-ink-2 outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="smallcaps">Medications</label>
        <textarea
          value={draft.medications}
          onChange={set("medications")}
          rows={2}
          placeholder='One per line: "Metformin 500 mg twice daily"'
          className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1 font-mono text-[12.5px] text-ink outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="smallcaps">Recent labs</label>
        <textarea
          value={draft.recentLabs}
          onChange={set("recentLabs")}
          rows={2}
          placeholder='One per line: "A1c 7.8 2025-04"'
          className="mt-1 w-full resize-none border-0 border-b border-rule bg-transparent py-1 font-mono text-[12.5px] text-ink outline-none placeholder:text-ink-3 focus:border-ink"
        />
      </div>
    </div>
  );
}

interface ChatStep {
  key: keyof DraftState;
  q: string;
  hint?: string;
}

const STEPS: ChatStep[] = [
  { key: "name", q: "What's the patient's name?" },
  { key: "age", q: "Age?", hint: "Numbers only — leave blank to skip." },
  {
    key: "pronouns",
    q: "Pronouns?",
    hint: "e.g. she/her — or skip if not known.",
  },
  {
    key: "primaryCondition",
    q: "Primary condition?",
    hint: "Short label, e.g. Type 2 diabetes.",
  },
  {
    key: "ehrSummary",
    q: "One-line EHR summary you'd want the next clinician to see?",
  },
  {
    key: "medications",
    q: "Any current medications?",
    hint: 'One per line: "Metformin 500 mg twice daily". Blank to skip.',
  },
  {
    key: "recentLabs",
    q: "Any recent labs?",
    hint: 'One per line: "A1c 7.8 2025-04". Blank to skip.',
  },
];

interface Turn {
  role: "ai" | "user";
  text: string;
}

function ChatForm({
  draft,
  setDraft,
  onSwitchToManual,
}: {
  draft: DraftState;
  setDraft: React.Dispatch<React.SetStateAction<DraftState>>;
  onSwitchToManual: () => void;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [turns, setTurns] = useState<Turn[]>([{ role: "ai", text: STEPS[0].q }]);
  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [stepIndex]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [turns]);

  const advance = (value: string) => {
    const trimmed = value.trim();
    const current = STEPS[stepIndex];
    setDraft((d) => ({ ...d, [current.key]: trimmed }));
    const userTurn: Turn = {
      role: "user",
      text: trimmed || "(skipped)",
    };
    const nextIndex = stepIndex + 1;
    const next: Turn[] = [...turns, userTurn];
    if (nextIndex < STEPS.length) {
      next.push({ role: "ai", text: STEPS[nextIndex].q });
    } else {
      next.push({
        role: "ai",
        text: "Looks good. When you're ready, hit **Save new patient** below.",
      });
    }
    setTurns(next);
    setStepIndex(nextIndex);
    setInput("");
  };

  const currentStep = STEPS[stepIndex];
  const done = stepIndex >= STEPS.length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex max-h-[320px] min-h-[240px] flex-col overflow-hidden rounded-md border border-rule bg-paper-2/60">
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 space-y-6 overflow-y-auto p-3"
        >
          {turns.map((t, i) => (
            <CopilotTurn
              key={i}
              role={t.role === "ai" ? "assistant" : "user"}
              content={t.text}
            />
          ))}
        </div>

        {!done ? (
          <div className="shrink-0 border-t border-rule bg-paper">
            {currentStep.hint ? (
              <Instruction className="px-3 pt-2 pb-1">
                {currentStep.hint}
              </Instruction>
            ) : null}
            <div className="flex items-end gap-2 bg-paper p-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                rows={1}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    advance(input);
                  }
                }}
                placeholder="Type your answer…"
                className="max-h-32 flex-1 resize-none bg-transparent px-1 py-1.5 text-[13.5px] text-ink outline-none placeholder:text-ink-3"
              />
              <button
                type="button"
                onClick={() => advance("")}
                className="btn-ghost shrink-0 text-[11px]"
                title="Leave this field blank"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={() => advance(input)}
                disabled={!input.trim() && currentStep.key === "name"}
                className="btn-primary shrink-0 rounded-full px-4"
              >
                Send
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {done ? (
        <Instruction>
          All set. Edit anything by switching to{" "}
          <button
            type="button"
            onClick={onSwitchToManual}
            className="underline hover:text-ink"
          >
            Manual
          </button>
          .
        </Instruction>
      ) : null}

      <div className="flex items-center justify-between">
        <Instruction>
          {stepIndex < STEPS.length
            ? `Step ${stepIndex + 1} of ${STEPS.length}`
            : "All questions answered."}
        </Instruction>
        <button
          type="button"
          onClick={onSwitchToManual}
          className="font-mono text-[10.5px] uppercase tracking-widest text-ink-3 hover:text-ink"
        >
          Switch to manual
        </button>
      </div>

      {/* Draft preview */}
      <details className="border-t border-rule pt-2">
        <summary className="cursor-pointer font-mono text-[10.5px] uppercase tracking-widest text-ink-3 hover:text-ink">
          Preview captured fields
        </summary>
        <dl className="mt-2 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1 font-serif text-[12.5px] text-ink-2">
          {(Object.keys(draft) as (keyof DraftState)[]).map((k) => (
            <DraftRow key={k} label={k} value={draft[k]} />
          ))}
        </dl>
      </details>
    </div>
  );
}

function DraftRow({
  label,
  value,
}: {
  label: keyof DraftState;
  value: string;
}) {
  if (!value) return null;
  return (
    <>
      <dt className="font-mono text-[10.5px] uppercase tracking-wider text-ink-3">
        {labelFor(label)}
      </dt>
      <dd className="whitespace-pre-wrap">{value}</dd>
    </>
  );
}

function labelFor(k: keyof DraftState): string {
  switch (k) {
    case "name":
      return "Name";
    case "age":
      return "Age";
    case "pronouns":
      return "Pronouns";
    case "primaryCondition":
      return "Condition";
    case "ehrSummary":
      return "EHR";
    case "medications":
      return "Meds";
    case "recentLabs":
      return "Labs";
  }
}

function parseMedications(
  raw: string,
): Patient["medications"] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      // best-effort: "Metformin 500 mg twice daily" → {name: "Metformin", dose: "500 mg", schedule: "twice daily"}
      const m = /^(\S+(?:\s+\S+)*?)\s+(\d+[^\s]*\s*(?:mg|mcg|g|ml|units?))\s*(.*)$/i.exec(
        line,
      );
      if (m) {
        return { name: m[1], dose: m[2], schedule: m[3] || "as directed" };
      }
      return { name: line, dose: "", schedule: "" };
    });
}

function parseLabs(raw: string): Patient["recentLabs"] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      // best-effort: "A1c 7.8 2025-04" → {label, value, at}
      const m = /^(\S+(?:\s+\S+)*?)\s+([\d.]+%?)\s*(.*)$/.exec(line);
      if (m) {
        return { label: m[1], value: m[2], at: m[3] || "" };
      }
      return { label: line, value: "", at: "" };
    });
}
