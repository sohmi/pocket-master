"use client";

import katex from "katex";
import React from "react";

interface MathBlockProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

function renderLatexSafe(latex: string, displayMode: boolean): string {
  const cleaned = latex.trim().replace(/^\$+|\$+$/g, "");
  return katex.renderToString(cleaned, {
    displayMode,
    throwOnError: false,
    strict: "ignore",
    output: "htmlAndMathml",
  });
}

export const MathFormula = React.memo(function MathFormula({
  latex,
  displayMode = false,
  className = "",
}: MathBlockProps) {
  const html = React.useMemo(() => renderLatexSafe(latex, displayMode), [latex, displayMode]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
});

/**
 * Memoized mixed-prose + KaTeX renderer so typing in forms never re-typesets
 * unchanged equations in chat threads or cards.
 */
export const MathProse = React.memo(function MathProse({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const tokens = React.useMemo(() => {
    const parts: Array<{ kind: "text" | "inline" | "display"; value: string }> = [];
    const regex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
    let lastIndex = 0;

    for (const match of text.matchAll(regex)) {
      const idx = match.index ?? 0;
      if (idx > lastIndex) {
        parts.push({ kind: "text", value: text.slice(lastIndex, idx) });
      }
      const token = match[0];
      if (token.startsWith("$$") && token.endsWith("$$")) {
        parts.push({ kind: "display", value: token.slice(2, -2) });
      } else {
        parts.push({ kind: "inline", value: token.slice(1, -1) });
      }
      lastIndex = idx + token.length;
    }

    if (lastIndex < text.length) {
      parts.push({ kind: "text", value: text.slice(lastIndex) });
    }
    return parts;
  }, [text]);

  return (
    <span className={className}>
      {tokens.map((part, idx) => {
        if (part.kind === "text") {
          return <React.Fragment key={idx}>{part.value}</React.Fragment>;
        }
        return (
          <MathFormula
            key={idx}
            latex={part.value}
            displayMode={part.kind === "display"}
            className="mx-0.5 inline-block align-middle"
          />
        );
      })}
    </span>
  );
});
