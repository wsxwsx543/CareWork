import { Fragment } from "react";
import { refLabel, splitRefTags } from "@/lib/refs";
import type { Homework } from "@/types";

interface TextWithRefsProps {
  children: string;
  homework?: Homework;
}

/** Inline text with [[t:Txx]] / [[s:category]] rendered as human-readable labels. */
export function TextWithRefs({ children, homework }: TextWithRefsProps) {
  const segments = splitRefTags(children);
  if (segments.length === 1 && segments[0].type === "text") {
    return <>{children}</>;
  }
  return (
    <>
      {segments.map((seg, i) => {
        if (seg.type === "text") {
          return seg.value ? <Fragment key={i}>{seg.value}</Fragment> : null;
        }
        return (
          <span
            key={i}
            className="font-sans not-italic underline decoration-rule-strong underline-offset-2"
          >
            {refLabel(seg.target, homework)}
          </span>
        );
      })}
    </>
  );
}
