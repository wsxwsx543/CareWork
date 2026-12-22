import { useCallback, useRef, useState } from "react";
import { streamChat, type ApiMessage } from "@/lib/ai";

export interface AiAssistRunOptions {
  system: string;
  user: string;
}

export interface AiAssistController {
  pending: boolean;
  value: string;
  error: string | null;
  run: (opts: AiAssistRunOptions) => Promise<string>;
  retry: () => Promise<string>;
  discard: () => void;
}

const STRIP_TAGS = /\[\[(t|s):[^\]]+\]\]/g;
const PROPOSAL_BLOCK = /```carework-proposal[\s\S]*?```/g;

function cleanResult(text: string): string {
  return text
    .replace(PROPOSAL_BLOCK, "")
    .replace(STRIP_TAGS, "")
    .trim();
}

/**
 * Run a one-shot streaming completion for inline AI assist fields.
 * The output is cleaned of ref tags / proposal blocks so it can be dropped
 * directly into a form field.
 */
export function useAiAssist(): AiAssistController {
  const [pending, setPending] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const lastOptsRef = useRef<AiAssistRunOptions | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async (opts: AiAssistRunOptions): Promise<string> => {
    lastOptsRef.current = opts;
    setPending(true);
    setError(null);
    setValue("");

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    const messages: ApiMessage[] = [
      { role: "system", content: opts.system },
      { role: "user", content: opts.user },
    ];

    let acc = "";
    return new Promise<string>((resolve) => {
      streamChat(
        { messages },
        {
          signal: ac.signal,
          onDelta: (delta) => {
            acc += delta;
            setValue(cleanResult(acc));
          },
          onDone: (full) => {
            const cleaned = cleanResult(full || acc);
            setValue(cleaned);
            setPending(false);
            resolve(cleaned);
          },
          onError: (msg) => {
            setError(msg);
            setPending(false);
            resolve("");
          },
        },
      );
    });
  }, []);

  const retry = useCallback(async (): Promise<string> => {
    if (!lastOptsRef.current) return "";
    return run(lastOptsRef.current);
  }, [run]);

  const discard = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPending(false);
    setValue("");
    setError(null);
  }, []);

  return { pending, value, error, run, retry, discard };
}
