"use client";

import React from "react";

/** Lightweight clean renderer for HackerEarth problem statements & constraints. */
export function MarkdownBlock({ content }: { content: string }) {
  const lines = content.split("\n");

  const renderInline = (text: string) => {
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={i}
            className="px-1.5 py-0.5 mx-0.5 rounded bg-slate-100 border border-he-border font-mono text-[12px] text-[#0F172A]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={i} className="font-semibold text-he-text-primary">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed text-he-text-primary">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith("### ")) {
          return (
            <h3 key={idx} className="text-[15px] font-bold text-he-text-primary pt-1">
              {trimmed.slice(4)}
            </h3>
          );
        }
        if (trimmed.startsWith("- ")) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-he-blue shrink-0" />
              <span>{renderInline(trimmed.slice(2))}</span>
            </div>
          );
        }
        if (/^\d+\.\s/.test(trimmed)) {
          const dotIdx = trimmed.indexOf(".");
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="font-mono text-[12px] font-semibold text-he-blue mt-0.5">
                {trimmed.slice(0, dotIdx + 1)}
              </span>
              <span>{renderInline(trimmed.slice(dotIdx + 1).trim())}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(trimmed)}</p>;
      })}
    </div>
  );
}
