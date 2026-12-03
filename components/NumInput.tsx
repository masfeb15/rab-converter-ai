"use client";
import { useEffect, useState } from "react";
import { fmtNum, parseNum } from "@/lib/format";

export function NumInput({ value, onCommit, onFocus, label, className = "" }: {
  value: number | null; onCommit: (v: number | null) => void; onFocus?: () => void; label: string; className?: string;
}) {
  const [text, setText] = useState(fmtNum(value));
  useEffect(() => setText(fmtNum(value)), [value]);
  return (
    <input
      aria-label={label} inputMode="decimal" className={`cell num ${className}`} value={text}
      onFocus={onFocus} onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const n = text.trim() === "" ? null : parseNum(text);
        if (text.trim() !== "" && n == null) setText(fmtNum(value)); // input tidak valid: kembalikan
        else if (n !== value) onCommit(n);
        else setText(fmtNum(value));
      }}
    />
  );
}
