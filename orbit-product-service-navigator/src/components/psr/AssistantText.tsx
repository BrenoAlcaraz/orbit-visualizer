// Minimal, safe renderer for assistant answers: paragraphs, bullet and numbered lists, **bold**,
// and citation numbers like [1]. Builds React nodes only (no HTML injection).
import type { ReactNode } from "react";

type Block = { kind: "p"; lines: string[] } | { kind: "ul" | "ol"; items: string[] };

function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    const last = blocks[blocks.length - 1];
    if (!line) {
      blocks.push({ kind: "p", lines: [] });
    } else if (bullet?.[1] !== undefined || numbered?.[1] !== undefined) {
      const kind = bullet ? "ul" : "ol";
      const item = (bullet?.[1] ?? numbered?.[1])!;
      if (last?.kind === kind) last.items.push(item);
      else blocks.push({ kind, items: [item] });
    } else if (last?.kind === "p") {
      last.lines.push(line);
    } else {
      blocks.push({ kind: "p", lines: [line] });
    }
  }
  return blocks.filter((b) => (b.kind === "p" ? b.lines.length > 0 : b.items.length > 0));
}

function inline(text: string, key: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part))
      return <strong key={`${key}-${i}`}>{part.slice(2, -2)}</strong>;
    if (/^\[\d+\]$/.test(part)) {
      return (
        <sup key={`${key}-${i}`} className="ml-0.5 font-semibold text-primary">
          {part}
        </sup>
      );
    }
    return part;
  });
}

export function AssistantText({ text }: { text: string }) {
  return (
    <div className="space-y-2 leading-relaxed">
      {toBlocks(text).map((b, i) => {
        if (b.kind === "p") return <p key={i}>{inline(b.lines.join(" "), `p${i}`)}</p>;
        const List = b.kind;
        return (
          <List
            key={i}
            className={`space-y-1 pl-5 ${b.kind === "ul" ? "list-disc" : "list-decimal"}`}
          >
            {b.items.map((item, j) => (
              <li key={j}>{inline(item, `l${i}-${j}`)}</li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
